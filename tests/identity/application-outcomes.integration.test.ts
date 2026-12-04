import { beforeAll, afterAll, it, expect } from "vitest";
import { chromium, expect as webExpect } from "@playwright/test";
import { LocalFixtures, type LocalMember } from "../support/local-fixtures";
import { outcomePageSchema, summarizeOutcomes } from "../../src/modules/outcomes/analytics";
let stack: LocalFixtures, owner: LocalMember, other: LocalMember;
const ids: string[] = [];
beforeAll(async () => {
  stack = await LocalFixtures.open();
  owner = await stack.member();
  other = await stack.member();
  for (let i = 0; i < 25; i++) {
    const id = crypto.randomUUID();
    ids.push(id);
    await stack.sql.query(
      "insert into public.applications(id,user_id,job_key,job_snapshot,cycle,stage) values($1,$2,$3,$4,1,'Saved')",
      [
        id,
        owner.id,
        crypto.randomUUID(),
        { title: `Authored outcome ${i}`, company: "Synthetic company", sources: [] },
      ],
    );
    if (i === 2)
      await stack.sql.query(
        "insert into public.application_events(application_id,actor_id,revision,kind,stage) values($1,$2,1,'stage','Interview')",
        [id, owner.id],
      );
    if (i < 12)
      await stack.sql.query(
        "insert into public.application_events(application_id,actor_id,revision,kind,stage) values($1,$2,2,'stage','Applied')",
        [id, owner.id],
      );
    if (i === 0)
      await stack.sql.query(
        "insert into public.application_events(application_id,actor_id,revision,kind,stage) values($1,$2,3,'stage','Interview')",
        [id, owner.id],
      );
    if (i === 1)
      await stack.sql.query(
        "insert into public.application_events(application_id,actor_id,revision,kind,stage) values($1,$2,3,'stage','Offer')",
        [id, owner.id],
      );
  }
});
afterAll(async () => {
  await stack?.close();
});
it("counts complete retained histories and only milestones after the first Applied event", async () => {
  const response = await stack.request("outcomes/applications", owner);
  expect(response.status).toBe(200);
  const page = outcomePageSchema.parse((await response.json()).data);
  expect(page.data).toHaveLength(25);
  const totals = summarizeOutcomes(page.data);
  expect(totals.summary).toEqual({
    total: 12,
    replies: 0,
    replyKnown: 0,
    interviews: 1,
    offers: 1,
  });
  expect(totals.excluded).toBe(13);
  expect(page.data.find((r) => r.id === ids[2])?.interview).toBe(false);
  expect((await stack.request("outcomes/applications")).status).toBe(401);
  const otherPage = await stack.request("outcomes/applications", other);
  expect((await otherPage.json()).data.data).toEqual([]);
});
it("accepts explicit owner context with isolated optimistic revisions and export coverage", async () => {
  const data = {
    expectedRevision: 0,
    channel: "referral",
    reply: "received",
    resumeVersionId: null,
  };
  expect(
    (await stack.request(`outcomes/applications/${ids[0]}`, other, "PATCH", data)).status,
  ).toBe(404);
  const response = await stack.request(`outcomes/applications/${ids[0]}`, owner, "PATCH", data);
  expect(response.status).toBe(200);
  const page = outcomePageSchema.parse((await response.json()).data);
  expect(summarizeOutcomes(page.data).summary.replyKnown).toBe(1);
  expect(summarizeOutcomes(page.data).summary.replies).toBe(1);
  expect(page.data.find((r) => r.id === ids[0])?.attribution.expectedRevision).toBe(1);
  expect(
    (await stack.request(`outcomes/applications/${ids[0]}`, owner, "PATCH", data)).status,
  ).toBe(409);
  expect(
    (
      await stack.request(`outcomes/applications/${ids[0]}`, owner, "PATCH", {
        ...data,
        expectedRevision: 1,
        resumeVersionId: crypto.randomUUID(),
      })
    ).status,
  ).toBe(404);
  const snapshot = await stack.sql.query("select public.account_export_snapshot($1) as payload", [
    owner.id,
  ]);
  expect(snapshot.rows[0].payload.data.applicationOutcomes).toHaveLength(25);
  const raw = await owner.client.from("application_outcome_attribution").select("*");
  expect(raw.error).not.toBeNull();
});
it("shows small-sample limits and saves reported context on mobile", async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    await context.addCookies(
      owner.cookie.split("; ").map((part) => {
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
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    await page.goto(`${stack.origin}/outcomes/`);
    await webExpect(page.getByRole("heading", { name: "Compare reported channels" })).toBeVisible();
    await webExpect(
      page.getByText("Insufficient sample (fewer than 10)", { exact: false }).first(),
    ).toBeVisible();
    await page
      .getByRole("button", {
        name: "Authored outcome 3 · Synthetic company · Cycle 1",
        exact: true,
      })
      .click();
    await page.getByLabel("Channel", { exact: true }).selectOption("company");
    await page.getByLabel("Reply status", { exact: true }).selectOption("not-yet");
    const saved = page.waitForResponse(
      (response) =>
        response.request().method() === "PATCH" &&
        response.status() !== 308 &&
        response.url().includes("/outcomes/applications/"),
    );
    await page.getByRole("button", { name: "Save reported context", exact: true }).click();
    expect((await saved).status()).toBe(200);
    await webExpect(
      page.getByRole("button", { name: "Save reported context", exact: true }),
    ).toBeEnabled();
    await page.reload();
    await page
      .getByRole("button", {
        name: "Authored outcome 3 · Synthetic company · Cycle 1",
        exact: true,
      })
      .click();
    await webExpect(page.getByLabel("Channel", { exact: true })).toHaveValue("company");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  } finally {
    await context.close();
    await browser.close();
  }
});
