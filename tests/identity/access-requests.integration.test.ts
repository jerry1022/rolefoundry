import { beforeAll, afterAll, beforeEach, afterEach, it, expect } from "vitest";
import type { PoolClient } from "pg";
import { createHash, createHmac } from "node:crypto";
import { LocalFixtures, type LocalMember } from "../support/local-fixtures";
let stack: LocalFixtures, admin: LocalMember, member: LocalMember, db: PoolClient;
const address = () => `rf-access-${crypto.randomUUID()}@identity.test.invalid`;
const bucket = () => createHash("sha256").update(crypto.randomUUID()).digest("hex");
beforeAll(async () => {
  stack = await LocalFixtures.open();
  admin = await stack.member(true);
  member = await stack.member();
});
afterAll(async () => {
  await stack?.close();
});
beforeEach(async () => {
  db = await stack.sql.connect();
  await db.query("begin");
});
afterEach(async () => {
  await db.query("rollback");
  db.release();
});
async function role(
  name: "postgres" | "service_role" | "authenticated" | "anon",
  user?: LocalMember,
) {
  await db.query("reset role");
  await db.query(`set local role ${name}`);
  await db.query(
    "select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claim.role',$2,true),set_config('request.jwt.claims',$3,true)",
    [user?.id ?? "", name, JSON.stringify({ sub: user?.id, role: name })],
  );
}
async function service(sql: string, args: unknown[] = []) {
  await role("service_role");
  return db.query(sql, args);
}
async function authenticated(user: LocalMember, sql: string, args: unknown[] = []) {
  await role("authenticated", user);
  return db.query(sql, args);
}
async function denied(action: () => Promise<unknown>, message: string) {
  await db.query("savepoint expected_failure");
  try {
    await expect(action()).rejects.toThrow(message);
  } finally {
    await db.query("rollback to savepoint expected_failure");
  }
}
async function submit(email = address(), key = bucket(), locale = "en") {
  await service("select public.identity_access_request_submit($1,$2,'access-request-v1',$3)", [
    email,
    locale,
    key,
  ]);
  return email.trim().toLowerCase();
}
async function request(email: string) {
  return (
    await service(
      "select * from public.identity_access_requests where email_hash=public.identity_email_hash($1)",
      [email],
    )
  ).rows[0];
}
async function approve(email = address()) {
  await submit(email);
  const row = await request(email);
  await authenticated(admin, "select public.identity_access_request_review($1,$2,'approve')", [
    row.id,
    row.revision,
  ]);
  return (await request(email))!;
}
async function claim() {
  return (await service("select public.identity_access_request_mail_claim() as result")).rows[0]
    .result;
}
async function begin(id: string, token: string) {
  return (
    await service("select public.identity_access_request_mail_begin($1,$2) as result", [id, token])
  ).rows[0].result;
}
async function settle(id: string, token: string, outcome: string) {
  return (
    await service("select public.identity_access_request_mail_settle($1,$2,$3) as result", [
      id,
      token,
      outcome,
    ])
  ).rows[0].result;
}

it("retains one opt-in request without creating an invitation, account or public-readable contact record", async () => {
  const email = address(),
    key = bucket();
  await submit(email.toUpperCase(), key, "zh-TW");
  await submit(email, key);
  const row = await request(email);
  expect(row.status).toBe("pending");
  expect(row.email).toBe(email);
  expect(row.locale).toBe("zh-TW");
  expect(row.mail_state).toBe("none");
  expect(
    Number(
      (
        await service(
          "select count(*) from public.invitations where email_hash=public.identity_email_hash($1)",
          [email],
        )
      ).rows[0].count,
    ),
  ).toBe(0);
  await role("postgres");
  expect(
    Number(
      (await db.query("select count(*) from auth.users where email=$1", [email])).rows[0].count,
    ),
  ).toBe(0);
  expect(
    (
      await db.query(
        "select public.identity_before_user_created(jsonb_build_object('user',jsonb_build_object('email',$1::text))) as result",
        [email],
      )
    ).rows[0].result.error.http_code,
  ).toBe(403);
  await denied(async () => {
    await role("anon");
    await db.query("select * from public.identity_access_requests");
  }, "permission denied");
  await denied(async () => {
    await role("anon");
    await db.query("select public.identity_access_request_submit($1,'en','access-request-v1',$2)", [
      email,
      key,
    ]);
  }, "permission denied");
  await denied(async () => {
    await role("authenticated", member);
    await db.query("select public.identity_access_request_submit($1,'en','access-request-v1',$2)", [
      email,
      key,
    ]);
  }, "permission denied");
  await denied(
    () => authenticated(member, "select public.identity_access_request_rows()"),
    "RF_FORBIDDEN",
  );
  const page = (
    await authenticated(admin, "select public.identity_access_request_rows() as result")
  ).rows[0].result;
  expect(page.ownerId).toBe(admin.id);
  expect(page.data).toHaveLength(1);
  expect(page.data[0].email).toBe(email);
  expect(page.data[0]).not.toHaveProperty("email_hash");
  expect(page.data[0]).not.toHaveProperty("mail_token");
});
it("bounds intake by edge-IP bucket and a separate global day cap, including duplicate submissions", async () => {
  const key = bucket(),
    email = address();
  await submit(email, key);
  await submit(email, key);
  await submit(address(), key);
  await denied(() => submit(address(), key), "RF_ACCESS_RATE_LIMIT");
  expect(
    (
      await service("select attempts from public.identity_access_request_limits where bucket=$1", [
        "ip:" + key,
      ])
    ).rows[0].attempts,
  ).toBe(3);
  await service(
    "update public.identity_access_request_limits set attempts=100 where bucket='intake'",
  );
  await denied(() => submit(address()), "RF_ACCESS_RATE_LIMIT");
  expect(
    Number((await service("select count(*) from public.identity_access_requests")).rows[0].count),
  ).toBe(2);
  await denied(
    () =>
      service("select public.identity_access_request_submit($1,'en','old',$2)", [
        address(),
        bucket(),
      ]),
    "RF_INVALID_INPUT",
  );
});
it("requires verified database administration and atomically creates one seven-day invitation and one mail queue entry", async () => {
  const email = await submit(),
    row = await request(email);
  await denied(
    () =>
      authenticated(member, "select public.identity_access_request_review($1,1,'approve')", [
        row.id,
      ]),
    "RF_FORBIDDEN",
  );
  await authenticated(admin, "select public.identity_access_request_review($1,1,'approve')", [
    row.id,
  ]);
  const approved = await request(email);
  expect(approved.status).toBe("approved");
  expect(approved.mail_state).toBe("queued");
  expect(approved.mail_attempts).toBe(0);
  expect(approved.invitation_id).toBeTruthy();
  const invitation = (
    await service("select * from public.invitations where id=$1", [approved.invitation_id])
  ).rows[0];
  expect(new Date(invitation.expires_at).getTime() - Date.now()).toBeGreaterThan(6.9 * 86400000);
  expect(new Date(invitation.expires_at).getTime() - Date.now()).toBeLessThanOrEqual(7 * 86400000);
  await denied(
    () =>
      authenticated(admin, "select public.identity_access_request_review($1,1,'approve')", [
        row.id,
      ]),
    "RF_CONFLICT",
  );
  expect(
    Number(
      (
        await service(
          "select count(*) from public.invitations where email_hash=public.identity_email_hash($1)",
          [email],
        )
      ).rows[0].count,
    ),
  ).toBe(1);
  await role("postgres");
  expect(
    (
      await db.query(
        "select public.identity_before_user_created(jsonb_build_object('user',jsonb_build_object('email',$1::text))) as result",
        [email],
      )
    ).rows[0].result,
  ).toEqual({});
  expect(
    Number(
      (await db.query("select count(*) from auth.users where email=$1", [email])).rows[0].count,
    ),
  ).toBe(0);
});
it("removes rejected contact addresses immediately and does not restore them on duplicate intake", async () => {
  const email = await submit(),
    row = await request(email);
  await authenticated(admin, "select public.identity_access_request_review($1,1,'reject')", [
    row.id,
  ]);
  await submit(email);
  const rejected = await request(email);
  expect(rejected.status).toBe("rejected");
  expect(rejected.email).toBeNull();
  expect(rejected.mail_state).toBe("none");
  expect(rejected.invitation_id).toBeNull();
  expect(await claim()).toBeNull();
});
it("can renew access for an Auth-only address without treating an unactivated Auth row as membership", async () => {
  const email = address(),
    id = crypto.randomUUID();
  await role("postgres");
  await db.query(
    "insert into auth.users(id,email,email_confirmed_at) values($1,$2,clock_timestamp())",
    [id, email],
  );
  await submit(email);
  const row = await request(email);
  expect(row.status).toBe("pending");
  await authenticated(admin, "select public.identity_access_request_review($1,$2,'approve')", [
    row.id,
    row.revision,
  ]);
  expect((await request(email)).status).toBe("approved");
  await role("postgres");
  expect(
    Number(
      (await db.query("select count(*) from public.profiles where user_id=$1", [id])).rows[0].count,
    ),
  ).toBe(0);
});
it("leases mail once, exposes only the approved recipient after begin, and rejects stale delivery tokens", async () => {
  const approved = await approve(),
    lease = await claim();
  expect(lease.id).toBe(approved.id);
  expect(await claim()).toBeNull();
  expect(await begin(lease.id, crypto.randomUUID())).toBeNull();
  const mail = await begin(lease.id, lease.token);
  expect(mail.email).toBe(approved.email);
  expect(mail.id).toBe(approved.id);
  expect(await begin(lease.id, lease.token)).toBeNull();
  expect(await settle(lease.id, crypto.randomUUID(), "accepted")).toBe(false);
  expect(await settle(lease.id, lease.token, "accepted")).toBe(true);
  expect((await request(approved.email)).mail_state).toBe("sent");
  expect(await claim()).toBeNull();
  expect(await settle(lease.id, lease.token, "accepted")).toBe(false);
});
it("does not automatically resend an uncertain SMTP attempt and caps explicit/known-safe retries", async () => {
  const approved = await approve(),
    first = await claim();
  await begin(first.id, first.token);
  await service(
    "update public.identity_access_requests set mail_lease_until=clock_timestamp()-interval '1 second' where id=$1",
    [first.id],
  );
  await service("select public.identity_access_request_prune()");
  let row = await request(approved.email);
  expect(row.mail_state).toBe("unknown");
  expect(await claim()).toBeNull();
  expect(await settle(first.id, first.token, "accepted")).toBe(false);
  await authenticated(admin, "select public.identity_access_request_mail_retry($1,$2)", [
    row.id,
    row.revision,
  ]);
  const second = await claim();
  expect(second.token).not.toBe(first.token);
  await begin(second.id, second.token);
  await settle(second.id, second.token, "retry");
  row = await request(approved.email);
  expect(row.mail_state).toBe("retry");
  expect(await claim()).toBeNull();
  await service(
    "update public.identity_access_requests set mail_available_at=clock_timestamp()-interval '1 second' where id=$1",
    [row.id],
  );
  const third = await claim();
  await begin(third.id, third.token);
  await settle(third.id, third.token, "retry");
  row = await request(approved.email);
  expect(row.mail_attempts).toBe(3);
  expect(row.mail_state).toBe("failed");
  await denied(
    () =>
      authenticated(admin, "select public.identity_access_request_mail_retry($1,$2)", [
        row.id,
        row.revision,
      ]),
    "RF_CONFLICT",
  );
  expect(await claim()).toBeNull();
});
it("recovers an abandoned pre-SMTP lease but cancels delivery after invitation revocation", async () => {
  const approved = await approve(),
    first = await claim();
  await service(
    "update public.identity_access_requests set mail_lease_until=clock_timestamp()-interval '1 second' where id=$1",
    [first.id],
  );
  await service("select public.identity_access_request_prune()");
  const second = await claim();
  expect(second.id).toBe(first.id);
  expect(second.token).not.toBe(first.token);
  expect(await begin(first.id, first.token)).toBeNull();
  await authenticated(admin, "select public.identity_revoke_invitation($1)", [
    approved.invitation_id,
  ]);
  expect(await begin(second.id, second.token)).toBeNull();
  const canceled = await request(approved.email);
  expect(canceled.mail_state).toBe("canceled");
  expect(canceled.mail_attempts).toBe(0);
});
it("prunes expired contact records and short-lived abuse counters", async () => {
  const email = await submit();
  await service(
    "update public.identity_access_requests set expires_at=clock_timestamp()-interval '1 second' where email=$1",
    [email],
  );
  await service(
    "update public.identity_access_request_limits set expires_at=clock_timestamp()-interval '1 second'",
  );
  await service("select public.identity_access_request_prune()");
  expect(await request(email)).toBeUndefined();
  expect(
    Number(
      (await service("select count(*) from public.identity_access_request_limits")).rows[0].count,
    ),
  ).toBe(0);
});
it("pages private requests with stable ordering and a server-derived reviewing owner", async () => {
  for (let i = 0; i < 25; i++) await submit();
  const first = (
    await authenticated(admin, "select public.identity_access_request_rows() as result")
  ).rows[0].result;
  expect(first.ownerId).toBe(admin.id);
  expect(first.data).toHaveLength(20);
  expect(first.next).not.toBeNull();
  const second = (
    await authenticated(admin, "select public.identity_access_request_rows($1,$2) as result", [
      first.next.createdAt,
      first.next.id,
    ])
  ).rows[0].result;
  expect(second.data).toHaveLength(5);
  expect(second.next).toBeNull();
  expect(new Set([...first.data, ...second.data].map((r) => r.id)).size).toBe(25);
  await denied(
    () =>
      authenticated(admin, "select public.identity_access_request_rows(clock_timestamp(),null)"),
    "RF_INVALID_INPUT",
  );
});
it("exposes generic same-origin intake and admin-only review through the real HTTP boundary", async () => {
  const email = address(),
    ip = `2001:db8::${crypto.randomUUID().slice(0, 4)}`;
  const ipBucket =
    "ip:" +
    createHmac("sha256", stack.env.SERVICE_ROLE_KEY)
      .update(`access-requests:v1:${ip}`)
      .digest("hex");
  const value = {
    email,
    locale: "zh-TW",
    policyVersion: "access-request-v1",
    contactPermission: true,
  };
  const extra = { "x-forwarded-for": ip };
  let accepted = 0;
  const windows = (
    await stack.sql.query(
      "select date_trunc('hour',clock_timestamp()) as hour,date_trunc('day',clock_timestamp() at time zone 'UTC') at time zone 'UTC' as day",
    )
  ).rows[0];
  try {
    expect((await stack.request("identity/admin/access-requests")).status).toBe(401);
    expect((await stack.request("identity/admin/access-requests", member)).status).toBe(403);
    expect(
      (
        await stack.request("identity/access-requests", undefined, "POST", value, {
          ...extra,
          Origin: "https://untrusted.test",
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await stack.request(
          "identity/access-requests",
          undefined,
          "POST",
          { ...value, contactPermission: false },
          extra,
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await stack.request(
          "identity/access-requests",
          undefined,
          "POST",
          { ...value, privateAnswer: "not accepted" },
          extra,
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await stack.request(
          "identity/access-requests",
          undefined,
          "POST",
          { ...value, padding: "x".repeat(1100) },
          extra,
        )
      ).status,
    ).toBe(413);
    for (const submittedEmail of [email, email, member.email]) {
      const receipt = await stack.request(
        "identity/access-requests",
        undefined,
        "POST",
        { ...value, email: submittedEmail },
        extra,
      );
      expect(receipt.status).toBe(202);
      accepted++;
      expect(await receipt.json()).toEqual({ data: { received: true } });
      expect(receipt.headers.get("cache-control")).toBe("no-store");
    }
    const limited = await stack.request(
      "identity/access-requests",
      undefined,
      "POST",
      { ...value, email: address() },
      extra,
    );
    expect(limited.status).toBe(429);
    expect((await limited.json()).error.code).toBe("RF_ACCESS_RATE_LIMIT");
    const listing = await stack.request("identity/admin/access-requests", admin),
      page = await listing.json();
    expect(listing.status).toBe(200);
    expect(page.ownerId).toBe(admin.id);
    const row = page.data.find((r: { email: string }) => r.email === email);
    expect(row.status).toBe("pending");
    expect(row.mailState).toBe("none");
    expect(
      (
        await stack.request(`identity/admin/access-requests/${row.id}/review`, member, "POST", {
          expectedOwnerId: admin.id,
          expectedRevision: row.revision,
          decision: "approve",
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await stack.request(`identity/admin/access-requests/${row.id}/review`, admin, "POST", {
          expectedOwnerId: crypto.randomUUID(),
          expectedRevision: row.revision,
          decision: "approve",
        })
      ).status,
    ).toBe(401);
    const approved = await stack.request(
      `identity/admin/access-requests/${row.id}/review`,
      admin,
      "POST",
      { expectedOwnerId: admin.id, expectedRevision: row.revision, decision: "approve" },
    );
    expect(approved.status).toBe(200);
    expect(
      (
        await stack.request(`identity/admin/access-requests/${row.id}/review`, admin, "POST", {
          expectedOwnerId: admin.id,
          expectedRevision: row.revision,
          decision: "approve",
        })
      ).status,
    ).toBe(409);
    expect(
      (await stack.request("identity/admin/access-requests?cursor=invalid", admin)).status,
    ).toBe(400);
    const stored = (
      await stack.sql.query(
        "select status,mail_state,mail_attempts from public.identity_access_requests where email=$1",
        [email],
      )
    ).rows[0];
    expect(stored).toEqual({ status: "approved", mail_state: "queued", mail_attempts: 0 });
    expect(
      Number(
        (await stack.sql.query("select count(*) from auth.users where email=$1", [email])).rows[0]
          .count,
      ),
    ).toBe(0);
  } finally {
    const cleanup = await stack.sql.connect();
    try {
      await cleanup.query("begin");
      await cleanup.query(
        "delete from public.identity_access_requests where email_hash=public.identity_email_hash($1)",
        [email],
      );
      await cleanup.query(
        "delete from public.invitations where email_hash=public.identity_email_hash($1)",
        [email],
      );
      for (const [name, start] of [
        [ipBucket, windows.hour],
        ["intake", windows.day],
      ]) {
        const result = await cleanup.query(
          "select attempts from public.identity_access_request_limits where bucket=$1 and window_start=$2 for update",
          [name, start],
        );
        if (result.rows.length && accepted > 0) {
          const count = result.rows[0].attempts;
          if (count <= accepted)
            await cleanup.query(
              "delete from public.identity_access_request_limits where bucket=$1 and window_start=$2",
              [name, start],
            );
          else
            await cleanup.query(
              "update public.identity_access_request_limits set attempts=attempts-$3 where bucket=$1 and window_start=$2",
              [name, start, accepted],
            );
        }
      }
      await cleanup.query("commit");
    } catch (error) {
      await cleanup.query("rollback");
      throw error;
    } finally {
      cleanup.release();
    }
  }
});
