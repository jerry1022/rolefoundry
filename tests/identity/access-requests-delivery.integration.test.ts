import { beforeAll, afterAll, beforeEach, afterEach, it, expect, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { createTransport } from "nodemailer";
import type { PoolClient } from "pg";
import type { SupabaseClient } from "@supabase/supabase-js";
import { LocalFixtures, type LocalMember } from "../support/local-fixtures";
import { captureSmtp } from "../support/capture-smtp";
import { accessInvitationDelivery } from "../../src/modules/identity/access-requests-delivery";
import type { ApplicationSmtp } from "../../src/modules/platform/smtp";
let stack: LocalFixtures,
  admin: LocalMember,
  db: PoolClient,
  capture: Awaited<ReturnType<typeof captureSmtp>>,
  transport: ReturnType<typeof createTransport>;
beforeAll(async () => {
  stack = await LocalFixtures.open();
  admin = await stack.member(true);
});
afterAll(async () => {
  await stack?.close();
});
beforeEach(async () => {
  db = await stack.sql.connect();
  await db.query("begin");
  capture = await captureSmtp();
  transport = createTransport({
    host: "127.0.0.1",
    port: capture.port,
    secure: false,
    ignoreTLS: true,
    connectionTimeout: 1000,
    greetingTimeout: 1000,
    socketTimeout: 2000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
});
afterEach(async () => {
  transport.close();
  await capture.close();
  await db.query("rollback");
  db.release();
});
async function role(name: "postgres" | "service_role" | "authenticated") {
  await db.query("reset role");
  await db.query(`set local role ${name}`);
  await db.query(
    "select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claim.role',$2,true)",
    [name === "authenticated" ? admin.id : "", name],
  );
}
async function stored(email: string) {
  await role("service_role");
  return (await db.query("select * from public.identity_access_requests where email=$1", [email]))
    .rows[0];
}
async function seed(approve = true) {
  const email = `rf-access-mail-${crypto.randomUUID()}@identity.test.invalid`;
  await role("service_role");
  await db.query("select public.identity_access_request_submit($1,'en','access-request-v1',$2)", [
    email,
    "b".repeat(64),
  ]);
  if (approve) {
    const row = await stored(email);
    await role("authenticated");
    await db.query("select public.identity_access_request_review($1,1,'approve')", [row.id]);
  }
  return email;
}
const calls: Record<string, { sql: string; values: (args: Record<string, unknown>) => unknown[] }> =
  {
    identity_access_request_prune: {
      sql: "select public.identity_access_request_prune() as result",
      values: () => [],
    },
    identity_access_request_mail_claim: {
      sql: "select public.identity_access_request_mail_claim() as result",
      values: () => [],
    },
    identity_access_request_mail_begin: {
      sql: "select public.identity_access_request_mail_begin($1,$2) as result",
      values: (a) => [a.p_id, a.p_token],
    },
    identity_access_request_mail_settle: {
      sql: "select public.identity_access_request_mail_settle($1,$2,$3) as result",
      values: (a) => [a.p_id, a.p_token, a.p_outcome],
    },
  };
// Relay the real worker RPCs into a rollback-only local DB transaction. SMTP uses a real TCP peer.
function client() {
  return {
    rpc: (name: string, args: Record<string, unknown> = {}) => ({
      abortSignal: async (signal: AbortSignal) => {
        signal.throwIfAborted();
        const call = calls[name];
        if (!call) throw Error("Unexpected test RPC");
        await role("service_role");
        const r = await db.query(call.sql, call.values(args));
        return { data: r.rows[0].result, error: null };
      },
    }),
  } as unknown as SupabaseClient;
}
function smtp(sender: ApplicationSmtp["transport"] = transport): ApplicationSmtp {
  return {
    transport: sender,
    from: "sender@identity.test.invalid",
    origin: "http://127.0.0.1:3200",
  };
}
it("hands an approved stored recipient to SMTP once and records server acceptance", async () => {
  const email = await seed(),
    delivery = accessInvitationDelivery(client(), smtp());
  expect(await delivery.tick(new AbortController().signal)).toBe(1);
  expect(capture.messages).toHaveLength(1);
  expect(capture.messages[0].from).toBe("sender@identity.test.invalid");
  expect(capture.messages[0].to).toEqual([email]);
  expect(capture.messages[0].data).toContain("RoleFoundry");
  const row = await stored(email);
  expect(row.mail_state).toBe("sent");
  expect(row.mail_attempts).toBe(1);
  expect(await delivery.tick(new AbortController().signal)).toBe(0);
  expect(capture.messages).toHaveLength(1);
});
it("does not send for a pending request or a revoked invitation", async () => {
  await seed(false);
  const email = await seed(),
    row = await stored(email);
  await role("authenticated");
  await db.query("select public.identity_revoke_invitation($1)", [row.invitation_id]);
  expect(await accessInvitationDelivery(client(), smtp()).tick(new AbortController().signal)).toBe(
    0,
  );
  expect(capture.messages).toHaveLength(0);
  expect((await stored(email)).mail_state).toBe("canceled");
});
it("prunes contact data with SMTP disabled without claiming approved email", async () => {
  const expired = await seed(false),
    queued = await seed();
  await role("service_role");
  await db.query(
    "update public.identity_access_requests set expires_at=clock_timestamp()-interval '1 second' where email=$1",
    [expired],
  );
  expect(await accessInvitationDelivery(client(), null).tick(new AbortController().signal)).toBe(0);
  expect(await stored(expired)).toBeUndefined();
  expect((await stored(queued)).mail_state).toBe("queued");
  expect(capture.messages).toHaveLength(0);
});
it("defers invitations at the daily mail cap without contacting SMTP or consuming an attempt", async () => {
  const email = await seed();
  await role("service_role");
  await db.query(
    "insert into public.identity_access_request_limits(bucket,window_start,attempts,expires_at) values('invitation-mail',date_trunc('day',clock_timestamp() at time zone 'UTC') at time zone 'UTC',50,clock_timestamp()+interval '2 days') on conflict(bucket,window_start) do update set attempts=50",
  );
  expect(await accessInvitationDelivery(client(), smtp()).tick(new AbortController().signal)).toBe(
    0,
  );
  const row = await stored(email);
  expect(row.mail_state).toBe("queued");
  expect(row.mail_attempts).toBe(0);
  expect(new Date(row.mail_available_at).getTime()).toBeGreaterThan(Date.now());
  expect(capture.messages).toHaveLength(0);
});
it("does not retry a transport response with no acceptance evidence", async () => {
  const email = await seed();
  let sends = 0;
  const sender = {
    sendMail: async () => {
      sends++;
      return {};
    },
  } as unknown as ApplicationSmtp["transport"];
  const delivery = accessInvitationDelivery(client(), smtp(sender));
  expect(await delivery.tick(new AbortController().signal)).toBe(1);
  expect((await stored(email)).mail_state).toBe("unknown");
  expect(await delivery.tick(new AbortController().signal)).toBe(0);
  expect(sends).toBe(1);
});
it("persists acceptance after the outer worker signal is aborted", async () => {
  const email = await seed(),
    controller = new AbortController();
  const sender = {
    sendMail: async (options: Parameters<typeof transport.sendMail>[0]) => {
      const result = await transport.sendMail(options);
      controller.abort();
      return result;
    },
  } as ApplicationSmtp["transport"];
  expect(await accessInvitationDelivery(client(), smtp(sender)).tick(controller.signal)).toBe(1);
  expect((await stored(email)).mail_state).toBe("sent");
  expect(capture.messages).toHaveLength(1);
});
it("leaves uncertain DATA failures for explicit review while known connection failures are bounded retries", async () => {
  const email = await seed();
  let attempts = 0;
  const sender = {
    sendMail: async () => {
      attempts++;
      throw Object.assign(new Error("Private transport details"), {
        command: attempts === 1 ? "DATA" : "CONN",
      });
    },
  } as unknown as ApplicationSmtp["transport"];
  const delivery = accessInvitationDelivery(client(), smtp(sender));
  await delivery.tick(new AbortController().signal);
  let row = await stored(email);
  expect(row.mail_state).toBe("unknown");
  expect(await delivery.tick(new AbortController().signal)).toBe(0);
  expect(attempts).toBe(1);
  await role("authenticated");
  await db.query("select public.identity_access_request_mail_retry($1,$2)", [row.id, row.revision]);
  await delivery.tick(new AbortController().signal);
  row = await stored(email);
  expect(row.mail_state).toBe("retry");
  expect(await delivery.tick(new AbortController().signal)).toBe(0);
  await role("service_role");
  await db.query(
    "update public.identity_access_requests set mail_available_at=clock_timestamp()-interval '1 second' where id=$1",
    [row.id],
  );
  await delivery.tick(new AbortController().signal);
  expect((await stored(email)).mail_state).toBe("failed");
  expect(await delivery.tick(new AbortController().signal)).toBe(0);
  expect(attempts).toBe(3);
  expect(capture.messages).toHaveLength(0);
});
