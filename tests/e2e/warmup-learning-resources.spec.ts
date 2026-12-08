import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
import { publishedJobSchema } from "../../src/modules/jobs/model";

test.skip(process.env.ROLEFOUNDRY_CATALOG_ENABLED !== "true", "Requires public course routes.");
test.use({ reducedMotion: "reduce", viewport: { width: 390, height: 844 } });
const id = "00000000-0000-4000-8000-0000000000a1";
const job = publishedJobSchema.parse({
  id,
  versionId: id,
  version: 1,
  revision: 1,
  company: "Authored local fixture",
  title: "Authored role",
  track: "Engineering & data",
  specialization: "ai-llm-applications",
  location: null,
  workplace: "Remote",
  level: "Entry",
  salary: null,
  summary: "Authored browser fixture, not a real opening.",
  responsibilities: [],
  conditions: { workAuthorization: null, education: null, experienceYears: null },
  expiresAt: null,
  publishedAt: "2026-12-05T00:00:00Z",
  dictionaryVersion: 1,
  sourceDictionaryVersion: 1,
  requirements: [
    {
      text: "Explain an evaluation",
      priority: "mandatory",
      skills: ["python", "ml.ops"],
      sourceSkills: ["python", "ml.ops"],
      skillLabels: { python: "Python", "ml.ops": "Model operations" },
      skillLabelsZhTw: { "ml.ops": "模型維運" },
    },
    {
      text: "Explain collaboration",
      priority: "preferred",
      skills: [],
      sourceSkills: [],
      skillLabels: {},
    },
  ],
  sources: [
    {
      id,
      name: "Authored fixture",
      publisher: "Authored fixture",
      url: "https://example.invalid/role",
      rightsSummary: "Local fixture",
      isDemo: false,
      freshness: "current",
      firstSeenAt: "2026-12-05T00:00:00Z",
      lastSeenAt: "2026-12-05T00:00:00Z",
      lastValidatedAt: null,
    },
  ],
});
async function setup(context: BrowserContext, page: Page, query = "") {
  const requests: { method: string; path: string; body: string | null }[] = [];
  await context.route("**/api/v1/**", async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    requests.push({
      method: request.method(),
      path: url.pathname + url.search,
      body: request.postData(),
    });
    if (url.pathname.replace(/\/$/, "") === `/api/v1/jobs/${id}`)
      await route.fulfill({ json: { data: job } });
    else if (url.pathname.startsWith("/api/v1/courses"))
      await route.fulfill({
        json: { data: [], nextCursor: null, revision: 1, dictionaryVersion: 1 },
      });
    else if (url.pathname.startsWith("/api/v1/skills"))
      await route.fulfill({
        json: {
          data: {
            version: 1,
            createdAt: "2026-12-05T00:00:00Z",
            skills: [],
            aliases: [],
            relations: [],
            trackSkills: [],
          },
        },
      });
    else
      await route.fulfill({
        status: 401,
        json: { error: { code: "RF_UNAUTHORIZED", message: "Sign in to continue." } },
      });
  });
  await page.goto(`/warmup/?job=${id}${query}`);
  await expect(
    page.getByRole("button", { name: "Use this role for practice", exact: true }),
  ).toBeVisible();
  return requests;
}
async function useRole(page: Page) {
  await page.getByRole("button", { name: "Use this role for practice", exact: true }).click();
  await page.getByLabel("Focus on one published requirement", { exact: true }).selectOption("0");
}
const resources = (page: Page) => page.locator(".warmup-resources");

test("opens only the selected published topic in a new tab while preserving the answer", async ({
  context,
  page,
}) => {
  const requests = await setup(context, page),
    draft = "Private rehearsal answer never enters a course URL.";
  await page.locator("#warmup-action").fill(draft);
  await expect(resources(page)).toHaveCount(0);
  await useRole(page);
  const link = resources(page).getByRole("link", {
    name: "Explore Python courses · Opens in a new tab",
    exact: true,
  });
  await expect(link).toHaveAttribute("href", "/courses/?skill=python");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  expect([...new Set(requests.map((r) => r.path))]).toEqual([`/api/v1/jobs/${id}`]);
  const opened = context.waitForEvent("page");
  await link.click();
  const tab = await opened;
  try {
    await expect(tab).toHaveURL(/\/courses\/\?skill=python$/);
    await expect(tab.getByLabel("Course skill filter", { exact: true })).toHaveValue("python");
    await expect(
      tab.getByText(
        "No reviewed resources match these filters. This provider may not cover the topic; no course is invented to fill the list.",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/warmup/\\?job=${id}$`));
    await expect(page.locator("#warmup-action")).toHaveValue(draft);
    expect(requests.every((r) => r.method === "GET" && !JSON.stringify(r).includes(draft))).toBe(
      true,
    );
    expect(requests.filter((r) => !/^\/api\/v1\/(jobs|courses|skills)/.test(r.path))).toEqual([]);
  } finally {
    await tab.close();
  }
});

test("updates resources with the chosen requirement and includes only its links in the text download", async ({
  context,
  page,
}) => {
  const requests = await setup(context, page);
  await useRole(page);
  await page.locator("#warmup-action").fill("My authored example remains unchanged.");
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download this practice", exact: true }).click();
  const file = await downloading,
    text = await readFile((await file.path())!, "utf8");
  expect(text).toContain("Learn for this requirement");
  expect(text).toContain("/courses/?skill=python");
  expect(text).toContain("/courses/?skill=ml.ops");
  expect(text).toContain("not an assessment of your ability");
  expect(text).toContain("an observable result and a limitation");
  await page.getByLabel("Focus on one published requirement", { exact: true }).selectOption("1");
  await expect(
    resources(page).getByText(
      "This requirement has no mapped skill topics. Browse the catalog to choose your own.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(resources(page).locator("a")).toHaveCount(1);
  await expect(resources(page).locator("a")).toHaveAttribute("href", "/courses/");
  await page.getByLabel("Focus on one published requirement", { exact: true }).selectOption("");
  await expect(resources(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Remove role context", exact: true }).click();
  await expect(page.locator("#warmup-action")).toHaveValue(
    "My authored example remains unchanged.",
  );
  expect([...new Set(requests.map((r) => r.path))]).toEqual([`/api/v1/jobs/${id}`]);
});

test("can retain separate drafts for two requirements and return to the shared draft", async ({
  context,
  page,
}) => {
  const requests = await setup(context, page);
  await useRole(page);
  const action = page.locator("#warmup-action");
  const scope = page.getByRole("checkbox", { name: "Separate drafts by role requirement" });
  const requirement = page.getByLabel("Focus on one published requirement", { exact: true });
  const shared = "Shared example for the original practice question.";
  const first = "My holdout evaluation script.";
  const second = "I reviewed a design with two teams.";
  await expect(scope).not.toBeChecked();
  await action.fill(shared);
  await scope.check();
  await expect(action).toHaveValue("");
  await action.fill(first);
  const notes = page.getByRole("button", { name: "Download role preparation notes" });
  await expect(notes).toHaveCount(0);
  await requirement.selectOption("1");
  await expect(action).toHaveValue("");
  await action.fill(second);
  await requirement.selectOption("0");
  await expect(action).toHaveValue(first);
  await scope.uncheck();
  await expect(action).toHaveValue(shared);
  await scope.check();
  await requirement.selectOption("1");
  await expect(action).toHaveValue(second);

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download this practice", exact: true }).click();
  const saved = await readFile((await (await download).path())!, "utf8");
  expect(saved).toContain("Explain collaboration");
  expect(saved).toContain(second);
  expect(saved).not.toContain(first);
  expect(saved).not.toContain(shared);
  const packet = page.waitForEvent("download");
  await notes.click();
  const archived = await packet;
  expect(archived.suggestedFilename()).toBe("rolefoundry-role-preparation.txt");
  const combined = await readFile((await archived.path())!, "utf8");
  expect(combined).toContain("Authored role · Authored local fixture");
  expect(combined).toContain("Mandatory · Explain an evaluation");
  expect(combined).toContain(first);
  expect(combined).toContain("Preferred · Explain collaboration");
  expect(combined).toContain(second);
  expect(combined).not.toContain(shared);

  const reusable = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download reusable draft (JSON)" }).click();
  const reloaded = JSON.parse(await readFile((await (await reusable).path())!, "utf8"));
  expect(reloaded.fields.action).toBe(second);
  expect(reloaded.fields).not.toHaveProperty("scope");
  expect(requests.filter(({ method }) => method !== "GET")).toEqual([]);
});

test("keeps localized topic labels and resource actions accessible in six mobile appearances", async ({
  context,
  page,
}, testInfo) => {
  const requests = await setup(context, page);
  await useRole(page);
  for (const [language, locale, heading, topic, dark, light] of [
    [
      "EN English",
      "en",
      "Learn for this requirement",
      "Model operations",
      "Dark theme",
      "Light theme",
    ],
    ["中文 繁體中文", "zh-TW", "針對這項要求補強", "模型維運", "深色主題", "淺色主題"],
    [
      "日本語 日本語",
      "ja",
      "この要件に向けて学ぶ",
      "Model operations",
      "ダークテーマ",
      "ライトテーマ",
    ],
  ]) {
    await page.getByRole("button", { name: language, exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(
      resources(page).getByRole("heading", { name: heading, exact: true }),
    ).toBeVisible();
    await expect(resources(page).locator('a[href="/courses/?skill=ml.ops"]')).toContainText(topic);
    for (const theme of [dark, light]) {
      await page.getByRole("button", { name: theme, exact: true }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    }
  }
  await resources(page).screenshot({ path: testInfo.outputPath("warmup-learning-ja-mobile.png") });
  expect([...new Set(requests.map((r) => r.path))]).toEqual([`/api/v1/jobs/${id}`]);
});

test("ignores an old role version even if its requirement index still exists", async ({
  context,
  page,
}) => {
  const requests = await setup(
    context,
    page,
    "&version=00000000-0000-4000-8000-0000000000b1&requirement=0",
  );
  await expect(page.locator(".warmup-role-offer")).toContainText(
    "This requirement link could not be matched.",
  );
  await page.locator("#warmup-action").fill("Keep my current answer.");
  await page.getByRole("button", { name: "Use this role for practice", exact: true }).click();
  await expect(page.getByLabel("Focus on one published requirement", { exact: true })).toHaveValue(
    "",
  );
  await expect(resources(page)).toHaveCount(0);
  await expect(page.locator("#warmup-action")).toHaveValue("Keep my current answer.");
  expect([...new Set(requests.map((r) => r.path))]).toEqual([`/api/v1/jobs/${id}`]);
});
