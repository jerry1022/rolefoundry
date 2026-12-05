import { beforeAll, afterAll, it, expect } from "vitest";
import { chromium, expect as webExpect } from "@playwright/test";
import { LocalFixtures, type LocalMember } from "../support/local-fixtures";
import { dailySnapshotSchema, dailySuggestions } from "../../src/modules/outcomes/daily";
import { emptyRadarPreferences } from "../../src/modules/outcomes/radar";
let stack: LocalFixtures,
  owner: LocalMember,
  other: LocalMember,
  packetId: string,
  projectId: string,
  feedbackId: string;
const requirement = "Build a Python data-validation pipeline and record evaluation failures.";
const privateAnswer = "Original private answer, authored only for a fixture.";
beforeAll(async () => {
  stack = await LocalFixtures.open();
  owner = await stack.member();
  other = await stack.member();
  const packet = await stack.request(
    "outcomes/packets",
    owner,
    "POST",
    {
      title: "Daily preparation fixture",
      company: "Authored company",
      description: requirement + "\nPRIVATE DESCRIPTION MUST NOT BE IN DAILY DATA.",
      resumeVersionId: null,
      locale: "en",
    },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  expect(packet.status).toBe(201);
  packetId = (await packet.json()).data.id;
  const project = await stack.request(
    "outcomes/projects",
    owner,
    "POST",
    { packetId, requirement, locale: "en" },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  expect(project.status).toBe(201);
  projectId = (await project.json()).data.id;
  const feedback = await stack.request(
    "outcomes/feedback",
    owner,
    "POST",
    {
      title: "Daily feedback fixture",
      company: "Authored company",
      question: "How would you measure failed data validations?",
      originalAnswer: privateAnswer,
      feedback: "PRIVATE FEEDBACK MUST NOT BE IN DAILY DATA.",
      interviewDate: null,
      origin: "practice",
    },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  expect(feedback.status).toBe(201);
  feedbackId = (await feedback.json()).data.id;
});
afterAll(async () => {
  await stack?.close();
});
it("returns a private owner-only progress projection without notes, source text or AI work", async () => {
  expect((await stack.request("outcomes/daily")).status).toBe(401);
  const before = await stack.sql.query(
    "select count(*)::int as n from public.tasks where user_id=$1",
    [owner.id],
  );
  const response = await stack.request("outcomes/daily", owner);
  expect(response.headers.get("cache-control")).toContain("no-store");
  const data = (await response.json()).data,
    snapshot = dailySnapshotSchema.parse(data);
  expect(snapshot.ownerId).toBe(owner.id);
  expect(snapshot.packets[0].id).toBe(packetId);
  expect(snapshot.projects[0].id).toBe(projectId);
  expect(snapshot.feedback[0].id).toBe(feedbackId);
  expect(JSON.stringify(data)).not.toContain("PRIVATE");
  expect(JSON.stringify(data)).not.toContain(privateAnswer);
  const after = await stack.sql.query(
    "select count(*)::int as n from public.tasks where user_id=$1",
    [owner.id],
  );
  expect(after.rows).toEqual(before.rows);
  const otherResponse = await stack.request("outcomes/daily", other),
    otherData = (await otherResponse.json()).data;
  expect(otherData.packets).toEqual([]);
  expect(otherData.projects).toEqual([]);
  expect(otherData.feedback).toEqual([]);
  const permission = await stack.sql.query(
    "select has_function_privilege('anon','public.career_daily_snapshot()','execute') as allowed",
  );
  expect(permission.rows[0].allowed).toBe(false);
});
it("opens the exact saved records from a time-bounded mobile daily plan and clears private activity on sign-out", async () => {
  const browser = await chromium.launch(),
    context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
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
    page.setDefaultTimeout(10000);
    await page.goto(`${stack.origin}/workspace/`);
    const feedbackLink = page.getByRole("link", {
      name: "Reflect on your recorded interview feedback",
      exact: true,
    });
    await webExpect(feedbackLink).toBeVisible();
    await webExpect(page.getByText("2 steps · about 25 minutes", { exact: true })).toBeVisible();
    await page.getByLabel("Available time today", { exact: true }).selectOption("60");
    await webExpect(page.getByText("3 steps · about 45 minutes", { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({ path: ".local/daily-actions-mobile.png", fullPage: true });
    await feedbackLink.click();
    await webExpect(page).toHaveURL(new RegExp(`feedback/\\?record=${feedbackId}`));
    await webExpect(
      page
        .locator("blockquote")
        .filter({ hasText: "How would you measure failed data validations?" }),
    ).toBeVisible();
    await page.goto(`${stack.origin}/workspace/`);
    await page
      .getByRole("link", { name: "Verify the opening for your saved preparation", exact: true })
      .click();
    await webExpect(page.getByLabel("Role title", { exact: true })).toHaveValue(
      "Daily preparation fixture",
    );
    await webExpect(page.getByLabel("Job description", { exact: true })).toHaveValue(
      requirement + "\nPRIVATE DESCRIPTION MUST NOT BE IN DAILY DATA.",
    );
    await page.goto(`${stack.origin}/workspace/`);
    await page.getByLabel("Available time today", { exact: true }).selectOption("60");
    await page.getByRole("link", { name: "Work on your project's baseline", exact: true }).click();
    await webExpect(page).toHaveURL(new RegExp(`projects/\\?record=${projectId}`));
    await webExpect(
      page.getByRole("group", { name: "Acceptance criteria and progress", exact: true }),
    ).toBeVisible();
    await page.goto(`${stack.origin}/workspace/`);
    await webExpect(feedbackLink).toBeVisible();
    await context.clearCookies();
    await page.getByRole("button", { name: "Refresh activity", exact: true }).click();
    await webExpect(
      page.getByText(
        "Your account changed or signed out. Sign in and refresh your private activity.",
        { exact: true },
      ),
    ).toBeVisible();
    await webExpect(page.getByText("Daily feedback fixture", { exact: true })).toHaveCount(0);
    await webExpect(
      page.getByRole("link", { name: "Reflect on your recorded interview feedback", exact: true }),
    ).toHaveCount(0);
  } finally {
    await context.close();
    await browser.close();
  }
});
it("changes recommendations only when saved progress changes and suppresses projects under zero weekly hours", async () => {
  await stack.request(`outcomes/packets/${packetId}`, owner, "PATCH", {
    expectedRevision: 1,
    letter: "Authored draft",
    checked: ["source"],
  });
  await stack.sql.query(
    "insert into public.career_preferences(user_id,weekly_hours) values($1,0) on conflict(user_id) do update set weekly_hours=0",
    [owner.id],
  );
  const response = await stack.request("outcomes/daily", owner),
    snapshot = dailySnapshotSchema.parse((await response.json()).data);
  const suggestions = dailySuggestions(snapshot, Date.now());
  expect(snapshot.weeklyHours).toBe(0);
  expect(suggestions.some((s) => s.kind === "packet-evidence")).toBe(true);
  expect(suggestions.some((s) => s.kind.startsWith("project-"))).toBe(false);
  await stack.request(`outcomes/packets/${packetId}`, owner, "DELETE", { expectedRevision: 2 });
  const after = await stack.request("outcomes/daily", owner),
    data = (await after.json()).data;
  expect(data.packets).toEqual([]);
  expect(data.projects).toEqual([]);
});
it("welcomes a first-time anonymous workspace visitor without claiming an account change", async () => {
  const browser = await chromium.launch(),
    context = await browser.newContext({ viewport: { width: 390, height: 844 } }),
    page = await context.newPage();
  try {
    await page.goto(`${stack.origin}/workspace/`);
    await webExpect(
      page.getByRole("heading", {
        name: "Sign in to connect your private career activity.",
        exact: true,
      }),
    ).toBeVisible();
    await webExpect(page.getByRole("link", { name: "Browse roles", exact: true })).toHaveAttribute(
      "href",
      "/#openings",
    );
    await webExpect(
      page.getByRole("link", { name: "Paste a job description", exact: true }),
    ).toHaveAttribute("href", "/prepare/");
    expect((await page.getByRole("alert").allTextContents()).filter((text) => text.trim())).toEqual(
      [],
    );
    await webExpect(page.getByLabel("Career activity", { exact: true })).toHaveCount(0);
    for (const [language, heading] of [
      ["中文 繁體中文", "登入後即可整合你的私人求職活動。"],
      ["日本語 日本語", "ログインして非公開のキャリア活動を表示しましょう。"],
    ]) {
      await page.getByRole("button", { name: language, exact: true }).click();
      await webExpect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }

    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  } finally {
    await context.close();
    await browser.close();
  }
});

it("links named-search owners to their radar while keeping saved search text out of daily data", async () => {
  const member = await stack.member();
  const savedName = "Private named search fixture";
  const preferences = { ...emptyRadarPreferences, query: "private owned query" };
  const saved = await stack.request("outcomes/radar", member, "PATCH", {
    operation: "save-search",
    expectedRevision: 0,
    searchId: null,
    name: savedName,
    preferences,
  });
  expect(saved.status).toBe(200);
  const searchId = (await saved.json()).data.savedSearches[0].id;
  const response = await stack.request("outcomes/daily", member);
  const payload = (await response.json()).data;
  expect(payload.radar).toEqual({
    hasPreferences: false,
    hasSavedSearches: true,
    lastReviewedAt: null,
  });
  expect(JSON.stringify(payload)).not.toContain(savedName);
  expect(JSON.stringify(payload)).not.toContain(preferences.query);
  expect(
    (await (await stack.request("outcomes/daily", other)).json()).data.radar.hasSavedSearches,
  ).toBe(false);

  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    await context.addCookies(
      member.cookie.split("; ").map((cookie) => {
        const separator = cookie.indexOf("=");
        return {
          name: cookie.slice(0, separator),
          value: cookie.slice(separator + 1),
          url: stack.origin,
          httpOnly: true,
          sameSite: "Lax" as const,
        };
      }),
    );
    const page = await context.newPage();
    await page.goto(`${stack.origin}/workspace/`);
    const link = page.getByRole("link", { name: "Reopen your saved radar searches", exact: true });
    await webExpect(link).toHaveAttribute("href", "/radar/#saved-radar-searches");
    await webExpect(
      page.locator("#daily-actions").getByText(savedName, { exact: true }),
    ).toHaveCount(0);
    await webExpect(
      page
        .getByRole("group", { name: "Match my saved job searches", exact: true })
        .getByRole("checkbox", { name: savedName, exact: true }),
    ).toHaveCount(1);
    await link.click();
    await webExpect(page).toHaveURL(`${stack.origin}/radar/#saved-radar-searches`);
    const section = page.locator("#saved-radar-searches");
    await webExpect(
      section.getByRole("heading", { name: "Saved radar searches", exact: true }),
    ).toBeInViewport();
    await section.getByLabel("Choose a radar search", { exact: true }).selectOption(searchId);
    await section.getByRole("button", { name: "Open saved search", exact: true }).click();
    await webExpect(page.getByLabel("Search jobs", { exact: true })).toHaveValue(preferences.query);
    const after = (await (await stack.request("outcomes/radar", member)).json()).data;
    expect(after).toMatchObject({ revision: 1, preferences: null, lastReviewedAt: null });
  } finally {
    await context.close();
    await browser.close();
  }
});
