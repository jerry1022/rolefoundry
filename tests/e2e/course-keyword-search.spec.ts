import { test, expect, type Page, type Route } from "@playwright/test";
import { courseSchema } from "../../src/modules/learning/model";
test.skip(process.env.ROLEFOUNDRY_CATALOG_ENABLED !== "true", "Requires public catalog routes.");
test.use({ reducedMotion: "reduce" });
const resource = (n: number, title: string) =>
  courseSchema.parse({
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    versionId: `00000000-0000-4000-8001-${String(n).padStart(12, "0")}`,
    providerId: "deeplearning-ai",
    title,
    url: `https://www.deeplearning.ai/courses/fixture-${n}/`,
    summary: "Authored local browser fixture, not a real course.",
    skills: ["rag"],
    prerequisiteSkills: [],
    prerequisiteCourseIds: [],
    language: "en",
    difficulty: "Beginner",
    format: "Course",
    officialMinutes: 45,
    editorialMinutes: null,
    durationNote: "Fictional duration",
    practice: {
      prompt: "Test a small example",
      completionCriteria: "Keep the example and result",
      minutes: 15,
    },
    version: 1,
    revision: 1,
    providerName: "Authored fixture publisher",
    availability: "available",
    lastReviewedAt: "2026-12-04T00:00:00Z",
    dictionaryVersion: 1,
    source: {
      id: "00000000-0000-4000-8000-000000000099",
      name: "Authored fixture",
      publisher: "Authored fixture publisher",
      rightsSummary: "Fictional fixture metadata",
      isDemo: true,
    },
  });
const alpha = resource(1, "Alpha fixture"),
  later = resource(2, "Later alpha fixture"),
  beta = resource(3, "Beta fixture");
const result = (data: unknown[], nextCursor: string | null = null) => ({
  data,
  nextCursor,
  revision: 1,
  dictionaryVersion: 1,
});
async function setup(page: Page, hold: (route: Route, url: URL) => Promise<boolean>) {
  await page.route("**/api/v1/skills**", (route) =>
    route.fulfill({
      json: {
        data: {
          version: 1,
          createdAt: "2026-12-04T00:00:00Z",
          skills: [],
          aliases: [],
          relations: [],
          trackSkills: [],
        },
      },
    }),
  );
  await page.route("**/api/v1/courses**", async (route) => {
    const url = new URL(route.request().url());
    if (await hold(route, url)) return;
    await route.fulfill({
      json: url.searchParams.get("q") === "beta" ? result([beta]) : result([alpha], "alpha-more"),
    });
  });
}
test("shows official lesson duration only on the matching reviewed course", async ({ page }) => {
  const url = "https://www.deeplearning.ai/courses/building-your-own-database-agent";
  await setup(page, async (route) => {
    await route.fulfill({
      json: result([
        { ...alpha, url, skills: ["sql"], source: { ...alpha.source, isDemo: false } },
        { ...beta, url, skills: ["sql"] },
      ]),
    });
    return true;
  });
  await page.goto("/courses/?q=database");
  const reviewed = page.locator("article").filter({ hasText: "Alpha fixture" });
  await expect(reviewed.getByText(/Connecting to a SQL Database.*10 minutes/)).toBeVisible();
  const demo = page.locator("article").filter({ hasText: "Beta fixture" });
  await expect(demo.getByText("Beta fixture", { exact: true })).toBeVisible();
  await expect(demo.getByText("Connecting to a SQL Database")).toHaveCount(0);
});
test("shows provider access by reviewed course type", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page, async (route) => {
    const source = { ...alpha.source, isDemo: false };
    await route.fulfill({
      json: result([
        { ...alpha, source, format: "Short course" },
        { ...later, source, format: "Specialization" },
        beta,
        { ...resource(4, "Unavailable fixture"), source, availability: "uncertain" },
      ]),
    });
    return true;
  });
  await page.goto("/courses/");
  const access = "Video, lab and credential access";
  const card = (title: string) =>
    page.locator("article.learning-card").filter({
      has: page.getByRole("heading", { name: title, exact: true }),
    });

  for (const title of ["Alpha fixture", "Later alpha fixture"]) {
    const course = card(title);
    await course.getByText(access, { exact: true }).click();
    await expect(course.getByText("Watch available course videos", { exact: false })).toBeVisible();
    await expect(
      course.getByText("Hosted labs and graded assignments", { exact: false }),
    ).toBeVisible();
    const policy = course.getByRole("link", { name: /^DeepLearning.AI membership details/ });
    await expect(policy).toHaveAttribute(
      "href",
      "https://info.deeplearning.ai/knowledge-base/types-of-memberships",
    );
    await expect(policy).toHaveAttribute("rel", "noopener noreferrer");
  }
  await expect(
    card("Alpha fixture").getByText("Short courses offer a Pro Accomplishment", {
      exact: false,
    }),
  ).toBeVisible();
  await expect(
    card("Later alpha fixture").getByText("Certificates require Pro", {
      exact: false,
    }),
  ).toBeVisible();
  await expect(card("Beta fixture").getByText(access)).toHaveCount(0);
  await expect(card("Unavailable fixture").getByText(access)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
test("a delayed old search page cannot append to the new query", async ({ page }) => {
  let release: () => Promise<void> = async () => {
    throw Error("No held page");
  };
  let markStarted: () => void = () => {};
  const started = new Promise<void>((r) => {
    markStarted = r;
  });
  await setup(page, async (route, url) => {
    if (!url.searchParams.has("cursor")) return false;
    await new Promise<void>((done) => {
      release = async () => {
        await route.fulfill({ json: result([later]) });
        done();
      };
      markStarted();
    });
    return true;
  });
  await page.goto("/courses/?q=alpha");
  await expect(page.locator(".learning-card h3")).toHaveText(["Alpha fixture"]);
  await page.getByRole("button", { name: "Load more course resources", exact: true }).click();
  await started;
  await page
    .getByRole("searchbox", { name: "Search course titles, topics and skills", exact: true })
    .fill("beta");
  await page.getByRole("button", { name: "Search courses", exact: true }).click();
  await expect(page.locator(".learning-card h3")).toHaveText(["Beta fixture"]);
  const oldResponse = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname.replace(/\/$/, "") === "/api/v1/courses" &&
      new URL(r.url()).searchParams.get("q") === "alpha",
  );
  await release();
  await (await oldResponse).finished();
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await expect(page.locator(".learning-card h3")).toHaveText(["Beta fixture"]);
  expect(new URL(page.url()).searchParams.get("q")).toBe("beta");
});
test("a late failed initial search cannot replace newer results or display its error", async ({
  page,
}) => {
  let release: () => Promise<void> = async () => {
    throw Error("No held search");
  };
  let markStarted: () => void = () => {};
  const started = new Promise<void>((r) => {
    markStarted = r;
  });
  await setup(page, async (route, url) => {
    if (url.searchParams.get("q") !== "alpha") return false;
    await new Promise<void>((done) => {
      release = async () => {
        await route.fulfill({
          status: 503,
          json: {
            error: {
              code: "RF_TEMPORARILY_UNAVAILABLE",
              message: "The course catalog is unavailable.",
            },
          },
        });
        done();
      };
      markStarted();
    });
    return true;
  });
  await page.goto("/courses/?q=alpha");
  await started;
  const input = page.getByRole("searchbox", {
    name: "Search course titles, topics and skills",
    exact: true,
  });
  await input.fill("ＢＥＴＡ  ");
  await input.press("Enter");
  await expect(page.locator(".learning-card h3")).toHaveText(["Beta fixture"]);
  const oldResponse = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname.replace(/\/$/, "") === "/api/v1/courses" &&
      new URL(r.url()).searchParams.get("q") === "alpha",
  );
  await release();
  await (await oldResponse).finished();
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await expect(page.locator(".learning-card h3")).toHaveText(["Beta fixture"]);
  await expect(page.locator(".learning-workspace").getByRole("alert")).toHaveCount(0);
  await expect(input).toHaveValue("beta");
  expect(new URL(page.url()).searchParams.get("q")).toBe("beta");
});
