import { test, expect, type Page, type Route } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test.use({ reducedMotion: "reduce" });
const connected = process.env.ROLEFOUNDRY_IDENTITY_ENABLED === "true";
const a = "00000000-0000-4000-8000-0000000000a1",
  b = "00000000-0000-4000-8000-0000000000b2";
const labels = ["Choose one target role", "Add one work example", "Start a practice interview"];
const gate = () => {
  let release!: () => void;
  const promise = new Promise<void>((r) => (release = r));
  return { promise, release };
};
const actions = (page: Page) => page.locator("#daily-actions");
function example(owner: string, source = "portfolio-reference") {
  return {
    id: owner,
    versionId: owner,
    version: 1,
    source,
    label: "Synthetic work example",
    context: source === "scenario" ? "Scored a quiz" : "Built an internal retrieval tool",
    observedAt: "2026-12-01T00:00:00Z",
    createdAt: "2026-12-01T00:00:00Z",
    skills: ["python"],
    claimedLevel: null,
    url: source === "portfolio-reference" ? "https://example.com/project" : null,
    sourceRef: null,
    sourceVersion: "1",
    rubricVersion: null,
    outcome: null,
    reviewState: source === "scenario" ? "scored" : "unreviewed",
  };
}
async function mock(page: Page) {
  const state = {
    owner: a as string | null,
    existing: false,
    urgent: false,
    longEvidence: false,
    quizOnly: false,
    failed: null as string | null,
    writes: [] as string[],
    hold: null as
      null | ((route: Route, owner: string, path: string, json: unknown) => Promise<void>),
  };
  page.on("request", (r) => {
    if (["POST", "PATCH", "PUT", "DELETE"].includes(r.method()))
      state.writes.push(new URL(r.url()).pathname);
  });
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url()),
      path = url.pathname.replace(/\/+$/, "").split("/").at(-1)!,
      owner = state.owner;
    if (!owner) {
      await route.fulfill({
        status: 401,
        json: { error: { code: "RF_UNAUTHORIZED", message: "Sign in to continue." } },
      });
      return;
    }
    if (path === state.failed || state.failed === "all") {
      await route.fulfill({
        status: 503,
        json: { error: { code: "RF_UNAVAILABLE", message: "Temporarily unavailable" } },
      });
      return;
    }
    let json: unknown = { data: [] };
    if (path === "applications") json = { ownerId: owner, data: [], nextCursor: null };
    if (path === "interviews")
      json = {
        data: {
          ownerId: owner,
          sessions: state.existing
            ? [
                {
                  id: owner,
                  locale: "en",
                  level: "mid",
                  weekly_hours: 2,
                  revision: 1,
                  state: "active",
                  answers: { project: "Synthetic saved answer" },
                  report: null,
                  error_code: null,
                  attempts: 0,
                  retake_of: null,
                  created_at: "2026-12-01T00:00:00Z",
                  updated_at: "2026-12-01T00:00:00Z",
                  lease_until: null,
                },
              ]
            : [],
        },
      };
    if (path === "evidence") {
      const cursor = Number(url.searchParams.get("cursor")?.split("-").at(-1) ?? 0);
      json = {
        ownerId: owner,
        data: state.longEvidence
          ? Array.from({ length: 50 }, (_, i) => ({
              ...example(owner, "scenario"),
              id: `00000000-0000-4000-8000-${String(cursor * 50 + i + 100).padStart(12, "0")}`,
            }))
          : state.quizOnly
            ? [example(owner, "scenario")]
            : state.existing
              ? [example(owner)]
              : [],
        nextCursor: state.longEvidence ? `page-${cursor + 1}` : null,
        revision: 1,
        dictionaryVersion: 1,
      };
    }
    if (path === "learning-plans")
      json = {
        ownerId: owner,
        data: state.existing
          ? [{ id: owner, jobId: b, status: "succeeded", createdAt: "2026-12-01T00:00:00Z" }]
          : [],
        nextCursor: null,
      };
    if (path === "daily")
      json = {
        data: {
          ownerId: owner,
          weeklyHours: 5,
          packets: state.urgent
            ? [
                {
                  id: owner,
                  title: "Synthetic saved preparation",
                  company: "Fixture",
                  checked: [],
                  updatedAt: "2026-12-01T00:00:00Z",
                },
              ]
            : [],
          projects: [],
          feedback: state.urgent
            ? [
                {
                  id: owner,
                  title: "Synthetic recorded feedback",
                  reviewed: false,
                  hasNextAnswer: false,
                  createdAt: "2026-12-01T00:00:00Z",
                },
              ]
            : [],
          radar: { hasPreferences: false, lastReviewedAt: null },
        },
      };
    if (path === "notifications")
      json = {
        data: {
          ownerId: owner,
          revision: 0,
          enabled: false,
          locale: "en",
          followups: true,
          jobChanges: true,
          newJobs: false,
          history: [],
        },
      };
    if (state.hold) await state.hold(route, owner, path, json);
    else await route.fulfill({ json });
  });
  return state;
}
async function ready(page: Page) {
  await expect(page.getByRole("button", { name: "Refresh activity", exact: true })).toBeEnabled();
}
test.describe("connected first-use actions", () => {
  test.skip(!connected, "Requires connected UI; all private transports mocked.");
  test("offers a practical first session within the chosen time in three languages", async ({
    page,
  }, info) => {
    const state = await mock(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/workspace/");
    await ready(page);
    for (let i = 0; i < labels.length; i++)
      await expect(
        actions(page).getByRole("link", { name: labels[i], exact: true }),
      ).toHaveAttribute("href", ["/jobs/", "/profile/", "/interviews/"][i]);
    await actions(page).getByLabel("Available time today", { exact: true }).selectOption("15");
    await expect(actions(page).locator("ol li")).toHaveCount(2);
    await expect(actions(page).getByRole("link", { name: labels[2], exact: true })).toHaveCount(0);
    await actions(page).getByLabel("Available time today", { exact: true }).selectOption("30");
    for (const [language, locale, translations, themes] of [
      ["EN English", "en", labels, ["Light theme", "Dark theme"]],
      [
        "中文 繁體中文",
        "zh-TW",
        ["選定一個目標職缺", "加入一個工作實例", "開始一次面試練習"],
        ["淺色主題", "深色主題"],
      ],
      [
        "日本語 日本語",
        "ja",
        ["目標の求人を1件選ぶ", "仕事の実例を1件追加", "面接練習を始める"],
        ["ライトテーマ", "ダークテーマ"],
      ],
    ] as const) {
      await page.getByRole("button", { name: language, exact: true }).click();
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      for (const text of translations)
        await expect(actions(page).getByRole("link", { name: text, exact: true })).toBeVisible();
      await expect(page.locator("#email-reminders button")).toBeVisible();
      for (const [themeIndex, theme] of themes.entries()) {
        await page.getByRole("button", { name: theme, exact: true }).click();
        await expect(page.locator("html")).toHaveAttribute(
          "data-theme",
          themeIndex === 0 ? "light" : "dark",
        );
        await page.evaluate(async () => {
          await Promise.allSettled(
            document
              .getAnimations()
              .filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime))
              .map((a) => a.finished),
          );
        });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        );
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
        if ((locale === "en" && themeIndex === 0) || (locale === "ja" && themeIndex === 1))
          await actions(page).screenshot({
            path: info.outputPath(`starting-${locale}-${themeIndex}.png`),
          });
      }
    }
    expect(state.writes).toEqual([]);
  });
  test("recognizes existing work and keeps its next action", async ({ page }) => {
    const state = await mock(page);
    state.existing = true;
    await page.goto("/workspace/");
    await ready(page);
    for (const label of labels)
      await expect(actions(page).getByRole("link", { name: label, exact: true })).toHaveCount(0);
    await expect(
      actions(page).getByRole("link", { name: "Continue practice", exact: true }),
    ).toHaveAttribute("href", `/interviews/?session=${a}`);
  });
  test("prioritizes saved feedback and preparation ahead of startup hints", async ({ page }) => {
    const state = await mock(page);
    state.urgent = true;
    await page.goto("/workspace/");
    await ready(page);
    await expect(actions(page).locator("ol a")).toHaveText([
      "Reflect on your recorded interview feedback",
      "Verify the opening for your saved preparation",
    ]);
    await actions(page).getByLabel("Available time today", { exact: true }).selectOption("60");
    await expect(actions(page).locator("ol a")).toHaveText([
      "Reflect on your recorded interview feedback",
      "Verify the opening for your saved preparation",
      labels[1],
    ]);
  });
  for (const failed of ["evidence", "interviews", "applications", "daily", "learning-plans"])
    test(`does not mistake a failed ${failed} read for empty activity`, async ({ page }) => {
      const state = await mock(page);
      state.failed = failed;
      await page.goto("/workspace/");
      await ready(page);
      const omitted =
        failed === "evidence" ? labels[1] : failed === "interviews" ? labels[2] : labels[0];
      await expect(actions(page).getByRole("link", { name: omitted, exact: true })).toHaveCount(0);
      const independent = failed === "evidence" ? labels[2] : labels[1];
      await expect(
        actions(page).getByRole("link", { name: independent, exact: true }),
      ).toBeVisible();
    });
  test("failed activity is unavailable rather than zero or a claim that no work is due", async ({
    page,
  }) => {
    const state = await mock(page);
    state.failed = "all";
    await page.goto("/workspace/");
    await ready(page);
    await expect(page.locator(".career-stats strong")).toHaveText(["—", "—", "—"]);
    await expect(page.getByLabel("Activity unavailable", { exact: true })).toHaveCount(3);
    await expect(
      actions(page).getByText(
        "Some activity could not be loaded. Refresh to check your next steps.",
        { exact: true },
      ),
    ).toBeVisible();
    for (const label of labels)
      await expect(actions(page).getByRole("link", { name: label, exact: true })).toHaveCount(0);
    state.failed = null;
    await page.getByRole("button", { name: "Refresh activity", exact: true }).click();
    await ready(page);
    await expect(page.locator(".career-stats strong")).toHaveText(["0", "0", "0"]);
    for (const label of labels)
      await expect(actions(page).getByRole("link", { name: label, exact: true })).toBeVisible();
  });
  test("a quiz result alone does not suppress the work-example step", async ({ page }) => {
    const state = await mock(page);
    state.quizOnly = true;
    await page.goto("/workspace/");
    await ready(page);
    await expect(page.locator(".career-stats strong")).toHaveText(["0", "0", "1"]);
    await expect(actions(page).getByRole("link", { name: labels[1], exact: true })).toBeVisible();
  });
  test("does not infer missing work examples from an incomplete evidence scan", async ({
    page,
  }) => {
    const state = await mock(page);
    state.longEvidence = true;
    await page.goto("/workspace/");
    await ready(page);
    await expect(page.locator(".career-stats strong")).toHaveText(["0", "0", "500"]);
    await expect(actions(page).getByRole("link", { name: labels[1], exact: true })).toHaveCount(0);
    await expect(actions(page).getByRole("link", { name: labels[0], exact: true })).toBeVisible();
  });
  test("a late old empty result cannot replace the next owner's established activity", async ({
    page,
  }) => {
    const state = await mock(page),
      hold = gate(),
      entered = gate(),
      settled = gate();
    let captured = false;
    state.hold = async (route, owner, path, json) => {
      if (owner === a && path === "evidence" && !captured) {
        captured = true;
        entered.release();
        await hold.promise;
        try {
          await route.fulfill({ json });
        } finally {
          settled.release();
        }
      } else await route.fulfill({ json });
    };
    try {
      await page.goto("/workspace/");
      await entered.promise;
      state.owner = b;
      state.existing = true;
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await ready(page);
      await expect(
        actions(page).getByRole("link", { name: "Continue practice", exact: true }),
      ).toBeVisible();
      hold.release();
      await settled.promise;
      await page.evaluate(
        () =>
          new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
      );
      for (const label of labels)
        await expect(actions(page).getByRole("link", { name: label, exact: true })).toHaveCount(0);
    } finally {
      hold.release();
      entered.release();
      settled.release();
    }
  });
  test("guests receive a sign-in path without private empty-state hints", async ({ page }) => {
    const state = await mock(page);
    state.owner = null;
    await page.goto("/workspace/");
    await expect(
      page.getByRole("heading", {
        name: "Sign in to connect your private career activity.",
        exact: true,
      }),
    ).toBeVisible();
    for (const label of labels)
      await expect(page.getByRole("link", { name: label, exact: true })).toHaveCount(0);
    expect(state.writes).toEqual([]);
  });
});
test("disconnected demos do not invent private starting advice", async ({ page }) => {
  test.skip(connected, "Disconnected deployment check.");
  const calls: string[] = [];
  await page.route("**/api/v1/**", async (route) => {
    calls.push(route.request().url());
    await route.fulfill({
      status: 503,
      json: { error: { code: "RF_UNAVAILABLE", message: "Disconnected" } },
    });
  });
  await page.goto("/workspace/");
  await expect(
    page.getByRole("heading", { name: "Career command center", exact: true }),
  ).toBeVisible();
  for (const label of labels)
    await expect(page.getByRole("link", { name: label, exact: true })).toHaveCount(0);
  await expect(page.locator(".career-stats strong")).toHaveText(["—", "—", "—"]);
  expect(calls).toEqual([]);
});
