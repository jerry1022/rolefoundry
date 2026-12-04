import { beforeAll, afterAll, it, expect } from "vitest";
import { chromium, expect as webExpect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { LocalFixtures, type LocalMember } from "../support/local-fixtures";
import { applicationSchema } from "../../src/modules/applications/model";
let stack: LocalFixtures, owner: LocalMember, other: LocalMember;
const marker = `external-${crypto.randomUUID()}`,
  input = {
    title: marker,
    company: "Owner-provided company",
    externalUrl: "https://jobs.test.invalid/private-role",
  };
beforeAll(async () => {
  stack = await LocalFixtures.open();
  owner = await stack.member();
  other = await stack.member();
});
afterAll(async () => {
  await stack?.close();
});
async function create(value: unknown = input, key = crypto.randomUUID(), user = owner) {
  return stack.request("applications/external", user, "POST", value, { "Idempotency-Key": key });
}
async function find(id: string, user = owner) {
  return stack.request(`applications/${id}`, user);
}
it("creates owner-private targets idempotently without public jobs, source IDs or reported submissions", async () => {
  const key = crypto.randomUUID();
  const [r, concurrent] = await Promise.all([create(input, key), create(input, key)]);
  expect(r.status).toBe(201);
  const a = applicationSchema.parse((await r.json()).data);
  expect(concurrent.status).toBe(201);
  expect((await concurrent.json()).data.id).toBe(a.id);
  expect(a).toMatchObject({
    targetKind: "external",
    jobId: null,
    jobVersionId: null,
    externalUrl: input.externalUrl,
    stage: "Saved",
    available: false,
    sources: [],
  });
  expect((await (await create(input, key)).json()).data.id).toBe(a.id);
  expect((await create({ ...input, title: "Different" }, key)).status).toBe(409);
  expect((await find(a.id, other)).status).toBe(404);
  expect((await stack.request(`applications/${a.id}`)).status).toBe(401);
  const b = (await (await create(input, key, other)).json()).data;
  expect(b.id).not.toBe(a.id);
  expect(b.ownerId).toBe(other.id);
  expect((await stack.request("jobs?" + new URLSearchParams({ q: marker }))).status).toBe(200);
  expect(
    (await (await stack.request("jobs?" + new URLSearchParams({ q: marker }))).json()).data,
  ).toEqual([]);
  expect(
    (
      await stack.sql.query("select count(*)::int n from public.job_versions where title=$1", [
        marker,
      ])
    ).rows[0].n,
  ).toBe(0);
  expect((await owner.client.from("applications").select("*")).error).not.toBeNull();
  expect(
    (
      await stack.request(`applications/${a.id}`, owner, "PATCH", {
        expectedRevision: 1,
        stage: "Applied",
        note: "",
        resumeVersionId: null,
        confirmationReference: null,
        targetKind: "catalog",
      })
    ).status,
  ).toBe(400);
});
it("retains manual history/reminders, starts a clean explicit cycle, and never resurrects a deleted request", async () => {
  const key = crypto.randomUUID(),
    a = (await (await create({ ...input, title: marker + " lifecycle" }, key)).json()).data;
  let r = await stack.request(`applications/${a.id}`, owner, "PATCH", {
    expectedRevision: 1,
    stage: "Applied",
    note: "Owner-authored note",
    resumeVersionId: null,
    confirmationReference: "Owner reported",
  });
  expect(r.status).toBe(200);
  let current = (await r.json()).data;
  r = await stack.request(
    `applications/${a.id}/follow-ups`,
    owner,
    "POST",
    {
      expectedRevision: current.revision,
      title: "My private next step",
      dueAt: "2026-12-08T00:00:00Z",
    },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  expect(r.status).toBe(201);
  current = (await r.json()).data;
  expect(current.followUps).toHaveLength(1);
  r = await stack.request(`applications/${a.id}`, owner, "PATCH", {
    expectedRevision: current.revision,
    stage: "Closed",
    note: current.note,
    resumeVersionId: null,
    confirmationReference: current.confirmationReference,
  });
  expect(r.status).toBe(200);
  current = (await r.json()).data;
  const cycleKey = crypto.randomUUID(),
    next = await stack.request(
      `applications/${a.id}/new-cycle`,
      owner,
      "POST",
      { expectedRevision: current.revision },
      { "Idempotency-Key": cycleKey },
    );
  expect(next.status).toBe(201);
  const fresh = applicationSchema.parse((await next.json()).data);
  expect(fresh).toMatchObject({
    cycle: 2,
    stage: "Saved",
    note: "",
    resume: null,
    confirmationReference: null,
    followUps: [],
    targetKind: "external",
    jobId: null,
    jobVersionId: null,
    externalUrl: input.externalUrl,
  });
  const replay = await stack.request(
    `applications/${a.id}/new-cycle`,
    owner,
    "POST",
    { expectedRevision: current.revision },
    { "Idempotency-Key": cycleKey },
  );
  expect((await replay.json()).data.id).toBe(fresh.id);
  expect(
    (
      await stack.request(
        `applications/${a.id}/new-cycle`,
        other,
        "POST",
        { expectedRevision: current.revision },
        { "Idempotency-Key": crypto.randomUUID() },
      )
    ).status,
  ).toBe(404);
  const history = await stack.request(`applications/${a.id}/events`, owner);
  expect(
    (await history.json()).data.some(
      (e: { kind: string; stage: string }) => e.kind === "stage" && e.stage === "Applied",
    ),
  ).toBe(true);
  expect(
    (
      await stack.request(`applications/${a.id}`, owner, "DELETE", {
        expectedRevision: current.revision,
      })
    ).status,
  ).toBe(200);
  expect((await create({ ...input, title: marker + " lifecycle" }, key)).status).toBe(409);
  expect(
    (
      await stack.sql.query(
        "select count(*)::int n from public.follow_up_tasks where application_id=$1",
        [a.id],
      )
    ).rows[0].n,
  ).toBe(0);
});
it("enforces direct-RPC and HTTP validation, origin checks and verified-owner admission", async () => {
  expect(
    (
      await stack.request("applications/external", undefined, "POST", input, {
        "Idempotency-Key": crypto.randomUUID(),
      })
    ).status,
  ).toBe(401);
  expect(
    (
      await stack.request("applications/external", owner, "POST", input, {
        "Idempotency-Key": crypto.randomUUID(),
        Origin: "https://untrusted.test.invalid",
      })
    ).status,
  ).toBe(403);
  for (const value of [
    null,
    [],
    { ...input, title: "\t\n" },
    { ...input, title: "😀".repeat(101) },
    { ...input, ownerId: other.id },
    { ...input, externalUrl: "javascript:alert(1)" },
    { ...input, externalUrl: "https://user:pass@example.com/" },
    { ...input, externalUrl: "https://example.com:99999/" },
    { ...input, externalUrl: "https://example.com:0/" },
    { ...input, externalUrl: "https://example.com/has space" },
    { ...input, externalUrl: "https://example.com/\\x" },
    { ...input, externalUrl: { url: "https://example.com/" } },
  ]) {
    expect((await create(value)).status).toBe(400);
    const rpc = await owner.client.rpc("application_track_external", {
      p_data: value,
      p_key: crypto.randomUUID(),
    });
    expect(rpc.error?.message).toContain("RF_INVALID_INPUT");
  }
});
it("runs private external entry, reload and owner-loss cleanup in the actual mobile browser", async () => {
  const member = await stack.member(),
    browser = await chromium.launch(),
    context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    }),
    page = await context.newPage();
  try {
    await context.addCookies(
      member.cookie.split("; ").map((part) => {
        const i = part.indexOf("=");
        return {
          name: part.slice(0, i),
          value: part.slice(i + 1),
          url: stack.origin,
          httpOnly: true,
          sameSite: "Lax" as const,
        };
      }),
    );
    await page.goto(stack.origin + "/applications/");
    await page.locator(".application-add > summary").click();
    await page.getByLabel("External role title", { exact: true }).fill(marker + " browser");
    await page.getByLabel("External company", { exact: true }).fill("Private browser company");
    await page.getByLabel("External role link (optional)", { exact: true }).fill(input.externalUrl);
    await page.getByRole("button", { name: "Save private external role", exact: true }).click();
    await webExpect(
      page
        .getByLabel("Selected application record")
        .getByRole("heading", { name: marker + " browser", exact: true }),
    ).toBeVisible();
    await webExpect(
      page.getByText(
        "Private external target, entered by you. Availability has not been checked.",
        { exact: true },
      ),
    ).toBeVisible();
    await webExpect(
      page.getByRole("link", { name: "Open your provided link ↗", exact: true }),
    ).toHaveAttribute("href", input.externalUrl);
    await webExpect(page.getByLabel("Application stage")).toHaveValue("Saved");
    await page.reload();
    await webExpect(page.getByLabel("Application stage")).toHaveValue("Saved");
    for (const language of ["中文 繁體中文", "日本語 日本語"]) {
      await page.getByRole("button", { name: language, exact: true }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.getByRole("button", { name: "EN English", exact: true }).click();
    await page.locator(".application-add > summary").click();
    await page.getByLabel("External role title", { exact: true }).fill("Unsaved private target");
    await context.clearCookies();
    await page.getByRole("button", { name: "Refresh tracked roles", exact: true }).click();
    await webExpect(page.getByLabel("Selected application record")).toHaveCount(0);
    await webExpect(page.getByLabel("External role title", { exact: true })).toHaveCount(0);
    await context.addCookies(
      other.cookie.split("; ").map((part) => {
        const i = part.indexOf("=");
        return {
          name: part.slice(0, i),
          value: part.slice(i + 1),
          url: stack.origin,
          httpOnly: true,
          sameSite: "Lax" as const,
        };
      }),
    );
    await page.getByRole("button", { name: "Refresh private tracker", exact: true }).click();
    await page.locator(".application-add > summary").click();
    await webExpect(page.getByLabel("External role title", { exact: true })).toHaveValue("");
    await webExpect(page.getByLabel("Selected application record")).toHaveCount(0);
  } finally {
    await context.close();
    await browser.close();
  }
});
it("removes external snapshots and request receipts with their owner", async () => {
  const member = await stack.member(),
    r = await create({ ...input, title: marker + " delete owner" }, crypto.randomUUID(), member);
  expect(r.status).toBe(201);
  // Remove only this fixture's admission/audit rows before removing its auth account.
  await stack.sql.query("delete from public.identity_audit where actor_id=$1 or subject_id=$1", [
    member.id,
  ]);
  await stack.sql.query(
    "delete from public.invitations where email_hash=public.identity_email_hash($1)",
    [member.email],
  );
  await stack.sql.query(
    "delete from public.identity_otp_requests where email_hash=public.identity_email_hash($1)",
    [member.email],
  );
  const removed = await stack.privileged.auth.admin.deleteUser(member.id);
  expect(removed.error).toBeNull();
  stack.users.splice(
    stack.users.findIndex((u) => u.id === member.id),
    1,
  );
  const counts = await stack.sql.query(
    "select (select count(*) from public.applications where user_id=$1)+(select count(*) from public.application_requests where user_id=$1)+(select count(*) from public.application_events where actor_id=$1) n",
    [member.id],
  );
  expect(Number(counts.rows[0].n)).toBe(0);
});
