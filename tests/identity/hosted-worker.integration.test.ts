import { beforeAll, afterAll, expect, test } from "vitest";
import { LocalFixtures } from "../support/local-fixtures";
let fx: LocalFixtures;
const own: string[] = [];
beforeAll(async () => {
  fx = await LocalFixtures.open();
});
afterAll(async () => {
  if (fx) {
    await fx.sql.query("delete from public.worker_instances where id=any($1::uuid[])", [own]);
    await fx.sql.query("delete from public.hosted_worker_dispatches where id=any($1::uuid[])", [
      own,
    ]);
    await fx.close();
  }
});
async function prepare() {
  const r = await fx.sql.query("select public.hosted_worker_prepare() as data");
  const data = r.rows[0].data;
  if (!data) throw Error("Existing worker is running; local fixture was not changed");
  own.push(data.id);
  return data;
}
const pulse = (token: string, body: unknown = {}) =>
  fx.request("admin/operations/pulse/", undefined, "POST", body, {
    Authorization: "Bearer " + token,
  });
test("browser users cannot mint capabilities or read infrastructure tables; diagnostics require admin", async () => {
  const member = await fx.member(),
    admin = await fx.member(true);
  expect((await fx.request("admin/operations/automation/")).status).toBe(401);
  expect((await fx.request("admin/operations/automation/", member)).status).toBe(403);
  const status = await fx.request("admin/operations/automation/", admin);
  expect(status.status).toBe(200);
  const raw = await status.text();
  expect(raw).not.toMatch(/token_hash|lease_token|leaseToken/);
  expect((await member.client.rpc("hosted_worker_prepare")).error).not.toBeNull();
  expect((await fx.privileged.rpc("hosted_worker_prepare")).error).not.toBeNull();
  expect((await member.client.from("hosted_worker_dispatches").select("*")).error).not.toBeNull();
});
test("single-use fenced admission rejects unknown, expired and concurrent capabilities", async () => {
  expect((await pulse("a".repeat(64))).status).toBe(401);
  const first = await prepare(),
    second = await prepare();
  const { createHash } = await import("node:crypto");
  const hash = (s: string) => createHash("sha256").update(s).digest("hex");
  const a = await fx.privileged.rpc("hosted_worker_claim", { p_hash: hash(first.token) });
  expect(a.error).toBeNull();
  expect(a.data.id).toBe(first.id);
  expect(
    (await fx.privileged.rpc("hosted_worker_claim", { p_hash: hash(second.token) })).data,
  ).toEqual({ busy: true });
  expect(
    (
      await fx.privileged.rpc("hosted_worker_finish", {
        p_id: first.id,
        p_lease: crypto.randomUUID(),
        p_failed: false,
        p_batches: 1,
      })
    ).data,
  ).toBe(false);
  expect(
    (
      await fx.privileged.rpc("hosted_worker_finish", {
        p_id: first.id,
        p_lease: a.data.leaseToken,
        p_failed: false,
        p_batches: 1,
      })
    ).data,
  ).toBe(true);
  expect((await pulse(first.token)).status).toBe(401);
  await fx.sql.query(
    "update public.hosted_worker_dispatches set expires_at=now()-interval '1 second' where id=$1",
    [second.id],
  );
  expect((await pulse(second.token)).status).toBe(401);
});
test("standalone bundle renders/parses readiness document and drains real worker without process-global side effects", async () => {
  const capability = await prepare();
  expect((await pulse(capability.token, { unexpected: true })).status).toBe(400);
  for (const invalid of [null, 4, "text", [], { unexpected: true }])
    expect((await pulse(capability.token, invalid)).status).toBe(400);
  const response = await pulse(capability.token);
  expect(await response.json()).toEqual({ code: "RF_COMPLETED", courseChecks: 0 });
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("no-store");
  const row = (
    await fx.sql.query(
      "select state,batches,lease_token from public.hosted_worker_dispatches where id=$1",
      [capability.id],
    )
  ).rows[0];
  expect(row.state).toBe("completed");
  expect(row.batches).toBeGreaterThan(0);
  expect(row.lease_token).toBeNull();
  expect((await pulse(capability.token)).status).toBe(401);
  expect((await fx.request("identity/policies/")).status).toBe(200);
}, 120000);
