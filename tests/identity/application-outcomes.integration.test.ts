import { beforeAll, afterAll, it, expect } from "vitest";
import { chromium, expect as webExpect } from "@playwright/test";
import { LocalFixtures, type LocalMember } from "../support/local-fixtures";
import { outcomePageSchema, summarizeOutcomes } from "../../src/modules/outcomes/analytics";
import AxeBuilder from "@axe-core/playwright";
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
        "insert into public.application_events(application_id,actor_id,revision,kind,stage,created_at) values($1,$2,2,'stage','Applied',$3)",
        [
          id,
          owner.id,
          i === 0
            ? "2026-12-04T00:00:00Z"
            : i === 1
              ? "2026-12-04T23:59:59.999Z"
              : i === 2
                ? "2026-12-05T00:00:00Z"
                : "2026-11-01T00:00:00Z",
        ],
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
it("reviews bounded Applied cohorts without writes, preserves editing scope and resets dates across owners", async () => {
  const browser = await chromium.launch(),
    context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    }),
    page = await context.newPage();
  const cookies = (member: LocalMember) =>
    member.cookie.split("; ").map((part) => {
      const i = part.indexOf("=");
      return {
        name: part.slice(0, i),
        value: part.slice(i + 1),
        url: stack.origin,
        httpOnly: true,
        sameSite: "Lax" as const,
      };
    });
  const writes: string[] = [];
  try {
    await context.addCookies(cookies(owner));
    page.on("request", (r) => {
      if (["POST", "PATCH", "PUT", "DELETE"].includes(r.method()))
        writes.push(new URL(r.url()).pathname);
    });
    await page.clock.install({ time: new Date("2026-12-04T12:00:00Z") });
    await page.goto(`${stack.origin}/outcomes/`);
    const total = page
      .getByRole("region", { name: "Recorded milestones" })
      .locator("article")
      .filter({ hasText: "Recorded applications" })
      .locator("strong");
    await webExpect(total).toHaveText("12");
    await page
      .getByRole("button", {
        name: "Authored outcome 3 · Synthetic company · Cycle 1",
        exact: true,
      })
      .click();
    await page.getByLabel("Channel", { exact: true }).selectOption("recruiter");
    await page.getByLabel("Applied from (UTC)", { exact: true }).fill("2026-12-04");
    await page.getByLabel("Applied through (UTC)", { exact: true }).fill("2026-12-04");
    await page.getByRole("button", { name: "Apply review dates", exact: true }).click();
    await webExpect(total).toHaveText("2");
    await webExpect(page.locator(".outcome-active-period")).toHaveText(
      "Review period: 2026-12-04 through 2026-12-04 (UTC).",
    );
    await webExpect(
      page.getByText(
        "Outside this review period: 10. Unusable Applied dates: 0. These records are excluded from the statistics.",
        { exact: true },
      ),
    ).toBeVisible();
    await webExpect(
      page.getByText(
        "No Applied event: 13 excluded. Missing milestones are unrecorded, not rejections.",
        { exact: true },
      ),
    ).toBeVisible();
    const records = page.locator(".outcome-records button");
    await webExpect(records).toHaveCount(25);
    const filter = page.getByLabel("Filter application records", { exact: true });
    await filter.selectOption("applied");
    await webExpect(records).toHaveCount(2);
    await filter.selectOption("unknown");
    await webExpect(records).toHaveCount(1);
    await webExpect(records).toHaveAccessibleName(
      "Authored outcome 1 · Synthetic company · Cycle 1",
    );
    await webExpect(records).toHaveAccessibleDescription("Reply status not recorded");
    await filter.selectOption("not-yet");
    await webExpect(records).toHaveCount(0);
    await webExpect(page.getByLabel("Channel", { exact: true })).toHaveValue("recruiter");
    await filter.selectOption("all");
    await page.getByLabel("Applied from (UTC)", { exact: true }).fill("2026-12-05");
    await page.getByRole("button", { name: "Apply review dates", exact: true }).click();
    await webExpect(
      page.getByText(
        "Choose valid dates with the start on or before the end. The current statistics are unchanged.",
        { exact: true },
      ),
    ).toBeVisible();
    await webExpect(total).toHaveText("2");
    await page.getByRole("button", { name: "Last 14 UTC days", exact: true }).click();
    await webExpect(total).toHaveText("2");
    await webExpect(page.locator(".outcome-active-period")).toHaveText(
      "Review period: 2026-11-21 through 2026-12-04 (UTC).",
    );
    await page.getByLabel("Applied from (UTC)", { exact: true }).fill("2020-01-01");
    await page.getByLabel("Applied through (UTC)", { exact: true }).fill("2020-01-01");
    await page.getByRole("button", { name: "Apply review dates", exact: true }).click();
    await webExpect(total).toHaveText("0");
    await webExpect(
      page.getByText(
        "No recorded applications in this review period. Try a wider range or review your application records.",
        { exact: true },
      ),
    ).toBeVisible();
    await page.getByRole("button", { name: "All retained history", exact: true }).click();
    await webExpect(total).toHaveText("12");
    const table = page.getByRole("region", { name: "Compare reported channels", exact: true });
    await table.focus();
    await page.keyboard.press("ArrowRight");
    await webExpect.poll(() => table.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
    for (const [language, locale] of [
      ["EN English", "en"],
      ["中文 繁體中文", "zh-TW"],
      ["日本語 日本語", "ja"],
    ]) {
      await page.getByRole("button", { name: language, exact: true }).click();
      await webExpect(page.locator("html")).toHaveAttribute("lang", locale);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    }
    await page
      .locator(".outcome-review-period")
      .screenshot({ path: ".local/outcome-review-period-mobile.png" });
    await page.getByRole("button", { name: "EN English", exact: true }).click();
    await page.getByRole("button", { name: "Last 30 UTC days", exact: true }).click();
    await context.clearCookies();
    await context.addCookies(cookies(other));
    const changed = page.waitForResponse(
      (r) => r.url().includes("/outcomes/applications/") && r.status() === 200,
    );
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await changed;
    await webExpect(page.locator(".outcome-active-period")).toHaveText(
      "Review period: all retained history.",
    );
    await webExpect(total).toHaveText("0");
    await webExpect(page.locator(".outcome-records button")).toHaveCount(0);
    await webExpect(page.getByLabel("Applied from (UTC)", { exact: true })).toHaveValue("");
    await webExpect(page.getByLabel("Applied through (UTC)", { exact: true })).toHaveValue("");
    expect(writes).toEqual([]);
  } finally {
    await context.close();
    await browser.close();
  }
});
