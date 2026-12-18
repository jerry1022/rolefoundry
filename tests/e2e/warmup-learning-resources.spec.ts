import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { publishedJobSchema } from "../../src/modules/jobs/model";
import { authoredJob as job } from "../support/authored-job";
import { fakeVoice } from "../support/voice-rehearsal";

test.skip(process.env.ROLEFOUNDRY_CATALOG_ENABLED !== "true", "Requires public course routes.");
test.use({ reducedMotion: "reduce", viewport: { width: 390, height: 844 } });
const id = job.id;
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
  expect([...new Set(requests.map((r) => r.path))]).toEqual([`/api/v1/jobs/${id}/`]);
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
  expect([...new Set(requests.map((r) => r.path))]).toEqual([`/api/v1/jobs/${id}/`]);
});

test("can retain separate drafts for two requirements and return to the shared draft", async ({
  context,
  page,
}) => {
  await fakeVoice(page);
  const requests = await setup(context, page);
  await useRole(page);
  const action = page.locator("#warmup-action");
  const scope = page.getByRole("checkbox", { name: "Separate drafts by role requirement" });
  const requirement = page.getByLabel("Focus on one published requirement", { exact: true });
  const shared = "Shared example for the original practice question.";
  const first = "My holdout evaluation script.";
  const second = "I reviewed a design with two teams.";
  const requirementsQuestion = /What have you done that demonstrates this requirement/;
  const questions = page.getByLabel("Choose a practice question", { exact: true });
  await expect(page.getByRole("heading", { name: requirementsQuestion })).toBeVisible();
  await expect(scope).not.toBeChecked();
  await action.fill(shared);
  await scope.check();
  await expect(action).toHaveValue("");
  await action.fill(first);
  await questions.selectOption("2");
  await expect(page.getByRole("heading", { name: /^If this requirement is new to you/ })).toBeVisible();
  await expect(action).toHaveValue("");
  await questions.selectOption("0");
  await expect(action).toHaveValue(first);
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
  expect(saved).toMatch(requirementsQuestion);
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
  const draftFile = (await (await reusable).path())!;
  const reloaded = JSON.parse(await readFile(draftFile, "utf8"));
  expect(reloaded.fields.action).toBe(second);
  expect(reloaded.question).toMatch(requirementsQuestion);
  expect(reloaded.question).toContain("Explain collaboration");
  expect(reloaded.fields).not.toHaveProperty("scope");
  const reader = await context.newPage();
  await reader.goto("/review/");
  await reader.getByLabel("Practice answer file (JSON)").setInputFiles({
    name: "rolefoundry-warmup.json",
    mimeType: "application/json",
    buffer: await readFile(draftFile),
  });
  const readerQuestion = reader.locator(".practice-review-source blockquote").first();
  await expect(readerQuestion).toContainText(requirementsQuestion);
  await expect(readerQuestion).toContainText("Explain collaboration");
  await reader.close();
  await page.getByRole("button", { name: "中文 繁體中文", exact: true }).click();
  await expect(page.getByRole("heading", { name: /^你有哪些經驗能展現這項要求/ })).toBeVisible();
  await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
  await expect(page.getByRole("heading", { name: /^この要件を満たす力を/ })).toBeVisible();
  await page.getByRole("button", { name: "EN English", exact: true }).click();
  await scope.uncheck();
  const voice = page.getByRole("region", { name: "Spoken rehearsal" });
  await voice.getByRole("button", { name: "Record my answer", exact: true }).click();
  await expect(voice.getByRole("button", { name: "Stop recording", exact: true })).toBeVisible();
  await requirement.selectOption("0");
  await expect(voice.getByRole("button", { name: "Record the selected question" })).toBeVisible();
  await expect(voice.locator(".warmup-voice-clip")).toContainText("Explain collaboration");
  await expect(action).toHaveValue(shared);
  await page.getByRole("button", { name: "Remove role context" }).click();
  await expect(page.getByRole("heading", { name: /^Describe a project where your own contribution/ })).toBeVisible();
  await expect(action).toHaveValue(shared);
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
  expect([...new Set(requests.map((r) => r.path))]).toEqual([`/api/v1/jobs/${id}/`]);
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
  expect([...new Set(requests.map((r) => r.path))]).toEqual([`/api/v1/jobs/${id}/`]);
});

test("guides local LLM regression evidence into the selected role requirement notes", async ({ page }) => {
  const requirement = "Run LLM regression tests in CI";
  const regressionJob = publishedJobSchema.parse({
    ...job,
    requirements: [
      ...job.requirements,
      {
        text: requirement,
        priority: "mandatory",
        skills: ["evaluation"],
        sourceSkills: ["evaluation"],
        skillLabels: { evaluation: "AI evaluation" },
      },
    ],
  });
  const writes: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (request.method() !== "GET" && pathname.startsWith("/api/v1/")) writes.push(pathname);
  });
  await page.route("**/api/v1/jobs**", async (route) => {
    const { pathname } = new URL(route.request().url());
    await route.fulfill({
      json: pathname.replace(/\/$/, "") === `/api/v1/jobs/${id}`
        ? { data: regressionJob }
        : {
            data: [regressionJob],
            nextCursor: null,
            revision: 1,
            recipe: "lexical-v1",
            appliedFilters: {},
            counts: {},
          },
    });
  });
  const roleQuery = `job=${id}&version=${id}&requirement=2`;
  const localUrl = `/warmup/?${roleQuery}&llmRegression=local`;
  await page.goto(`/courses/llm-regression/?${roleQuery}`);
  const role = page.getByRole("region", { name: "Prepare for this job requirement" });
  const linked = role.getByRole("link", { name: "Practice this requirement" });
  await expect(linked).toHaveAttribute("href", localUrl);
  const matches = page.locator(".learning-role-matches");
  await matches.locator(":scope > summary").click();
  await expect(matches.getByRole("link", { name: /^Practice this requirement/ }))
    .toHaveAttribute("href", localUrl);

  const workshop = page.getByRole("region", { name: "LLM regression worksheet" });
  await workshop.getByText("Run the release checks in Node.js", { exact: true }).click();
  const scriptDownload = page.waitForEvent("download");
  await workshop.getByRole("button", { name: "Download runnable regression checks" }).click();
  const script = await (await scriptDownload).path();
  const run = spawnSync(process.execPath, [script!], { encoding: "utf8" });
  expect(run.status).toBe(1);

  await workshop.getByRole("radio", { name: "Hold the release" }).check();
  await workshop.getByRole("button", { name: "Check release decision" }).click();
  await expect(linked).toHaveAttribute("href", `/warmup/?${roleQuery}&llmRegression=hold`);
  await linked.click();
  await page.getByRole("button", { name: "Use this role for practice", exact: true }).click();
  const focus = page.getByLabel("Focus on one published requirement");
  await expect(focus).toHaveValue("2");
  await page.getByRole("checkbox", { name: "Separate drafts by role requirement" }).check();
  await expect(page.getByText("Preview simulated LLM regression results", { exact: true })).toBeVisible();
  await page.getByText("Rehearse with a local result file", { exact: true }).click();
  await page.getByLabel("Local regression result file (JSON)").setInputFiles({
    name: "results.json",
    mimeType: "application/json",
    buffer: Buffer.from(run.stdout),
  });
  const evidence = page.getByLabel("Outcome and supporting evidence");
  await evidence.fill("I would add the escalation case to CI.");
  await page.getByRole("button", { name: "Add local results to this answer" }).click();
  await expect(evidence).toHaveValue(/Release gate blocked this local run/);
  await focus.selectOption("1");
  await expect(evidence).toHaveValue("");
  await evidence.fill("I would describe how I coordinated the review.");
  await focus.selectOption("2");
  await expect(evidence).toHaveValue(/^I would add the escalation case to CI\./);
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download role preparation notes" }).click();
  const notes = await readFile((await (await pending).path())!, "utf8");
  const [collaborationNotes, regressionNotes] = notes.split(`Mandatory · ${requirement}`);
  expect(collaborationNotes).toContain("I would describe how I coordinated the review.");
  expect(collaborationNotes).not.toContain("Local LLM regression result");
  expect(regressionNotes).toContain("I would add the escalation case to CI.");
  expect(regressionNotes).toContain("Baseline Pass; candidate Fail.");
  expect(notes).not.toContain("Explain an evaluation");
  expect(writes).toEqual([]);
});

test("shows topical jobs after an empty required-skill search and checks each practice link", async ({
  page,
}) => {
  const topicId = "00000000-0000-4000-8000-0000000000b2";
  const topicJob = publishedJobSchema.parse({
    ...job,
    id: topicId,
    versionId: topicId,
    title: "Authored LLM testing role",
    requirements: [
      ...job.requirements,
      {
        text: "Run LLM regression tests in CI",
        priority: "mandatory",
        skills: [],
        sourceSkills: [],
        skillLabels: {},
      },
    ],
  });
  const lookups: URL[] = [];
  let topicAttempts = 0;
  await page.route("**/api/v1/jobs/?**", async (route) => {
    const url = new URL(route.request().url());
    lookups.push(url);
    const topicSearch = url.searchParams.get("q") === "llm evaluation";
    if (topicSearch && ++topicAttempts === 1) {
      await route.fulfill({
        status: 503,
        json: { error: { code: "RF_UNAVAILABLE", message: "Local test outage" } },
      });
      return;
    }
    await route.fulfill({
      json: {
        data: topicSearch ? [job, topicJob] : [],
        nextCursor: null,
        revision: 1,
        recipe: "lexical-v1",
        appliedFilters: {},
        counts: {},
      },
    });
  });
  await page.goto("/courses/llm-regression/");
  const matches = page.locator(".learning-role-matches");
  await expect(matches.locator(":scope > summary")).toBeVisible();
  expect(lookups).toHaveLength(0);
  await matches.locator(":scope > summary").click();
  await expect(matches.getByText("No recently validated roles are tagged with this skill as a requirement.")).toBeVisible();
  await expect(matches.getByText("Related job results could not be loaded.")).toBeVisible();
  await matches.getByRole("button", { name: "Try again" }).click();
  await expect(matches.getByText("Related results from the public job search")).toBeVisible();
  const topicOnly = matches.getByRole("listitem").filter({
    has: page.getByRole("link", { name: "Authored role", exact: true }),
  });
  await expect(topicOnly).toBeVisible();
  await expect(topicOnly.getByRole("link", { name: /^Practice this requirement/ })).toHaveCount(0);
  const exact = matches.getByRole("listitem").filter({
    has: page.getByRole("link", { name: "Authored LLM testing role", exact: true }),
  });
  await expect(exact.getByText("Run LLM regression tests in CI")).toBeVisible();
  await expect(exact.getByRole("link", { name: /^Practice this requirement/ })).toHaveAttribute(
    "href",
    `/warmup/?job=${topicId}&version=${topicId}&requirement=2&llmRegression=local`,
  );
  expect(
    lookups.map((url) => url.searchParams.get("requiredSkill") ?? url.searchParams.get("q")).sort(),
  ).toEqual(["evaluation", "evaluation", "llm evaluation", "llm evaluation"]);
  expect(lookups.every((url) => url.searchParams.get("freshness") === "recent-validation")).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("keeps the exact workshop match available when the required-skill search fails", async ({
  page,
}) => {
  const exact = publishedJobSchema.parse({
    ...job,
    title: "Authored exact regression role",
    requirements: [
      {
        text: "Run LLM regression tests in CI",
        priority: "mandatory",
        skills: [],
        sourceSkills: [],
        skillLabels: {},
      },
    ],
  });
  await page.route("**/api/v1/jobs/?**", async (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (params.has("requiredSkill")) {
      await route.fulfill({
        status: 503,
        json: { error: { code: "RF_UNAVAILABLE", message: "Local test outage" } },
      });
      return;
    }
    await route.fulfill({
      json: {
        data: [exact],
        nextCursor: null,
        revision: 1,
        recipe: "lexical-v1",
        appliedFilters: {},
        counts: {},
      },
    });
  });
  await page.goto("/courses/llm-regression/");
  const preview = page.locator(".learning-role-matches");
  await preview.locator(":scope > summary").click();
  await expect(preview.getByText("Recently validated roles could not be loaded.")).toBeVisible();
  await expect(preview.getByText("Related results from the public job search")).toBeVisible();
  await expect(preview.getByText("Run LLM regression tests in CI")).toBeVisible();
  await expect(preview.getByRole("link", { name: /^Practice this requirement/ })).toHaveAttribute(
    "href",
    `/warmup/?job=${id}&version=${id}&requirement=0&llmRegression=local`,
  );
  await expect(preview.getByRole("button", { name: "Try again" })).toBeVisible();
});

test("prefers a verified workshop requirement over a broad required-skill result", async ({ page }) => {
  const evaluation = {
    ...job.requirements[0],
    text: "Define offline evaluation metrics",
    skills: ["evaluation"],
    sourceSkills: ["evaluation"],
    skillLabels: { evaluation: "AI evaluation" },
  };
  const general = publishedJobSchema.parse({ ...job, requirements: [evaluation] });
  const exactId = "00000000-0000-4000-8000-0000000000c3";
  const exact = publishedJobSchema.parse({
    ...job,
    id: exactId,
    versionId: exactId,
    title: "Authored exact regression role",
    requirements: [evaluation, {
      text: "Run LLM regression tests in CI",
      priority: "mandatory",
      skills: [],
      sourceSkills: [],
      skillLabels: {},
    }],
  });
  const lookups: string[] = [];
  await page.route("**/api/v1/jobs/?**", async (route) => {
    const params = new URL(route.request().url()).searchParams;
    const topic = params.get("q");
    lookups.push(topic || params.get("requiredSkill") || "");
    await route.fulfill({ json: {
      data: topic ? [general, exact] : [general],
      nextCursor: null,
      revision: 1,
      recipe: "lexical-v1",
      appliedFilters: {},
      counts: {},
    } });
  });
  await page.goto("/courses/llm-regression/");
  const preview = page.locator(".learning-role-matches");
  await preview.locator(":scope > summary").click();
  await expect(preview.getByText("Requirements matching this practice topic appear first.")).toBeVisible();
  const rows = preview.getByRole("listitem");
  await expect(rows).toHaveCount(2);
  await expect(rows.first().getByText("Run LLM regression tests in CI")).toBeVisible();
  await expect(rows.first().getByRole("link", { name: /^Practice this requirement/ })).toHaveAttribute(
    "href",
    `/warmup/?job=${exactId}&version=${exactId}&requirement=1&llmRegression=local`,
  );
  await expect(rows.last().getByRole("link", { name: /^Practice this requirement/ })).toHaveAttribute(
    "href",
    `/warmup/?job=${id}&version=${id}&requirement=0&llmRegression=local`,
  );
  expect(lookups.sort()).toEqual(["evaluation", "llm evaluation"]);
});

test("uses an edited resume line for local matching only on request and clears outdated cards", async ({
  page,
}) => {
  let queries: string[] = [];
  const leaks: string[] = [];
  page.on("request", (req) => {
    if (req.url().includes("private-marker") || req.method() !== "GET") leaks.push(req.url());
  });
  await page.route(/\/api\/v1\/jobs\/\?/, async (route) => {
    queries.push(new URL(route.request().url()).search);
    if (queries.length === 1)
      return route.fulfill({
        status: 503,
        json: { error: { message: "temporarily unavailable" } },
      });
    return route.fulfill({
      json: {
        data: queries.length === 3
          ? [{ ...job, id: crypto.randomUUID(), versionId: crypto.randomUUID(), title: "Additional public role" }]
          : [job],
        recipe: "lexical-v1",
        revision: 1,
        counts: {},
        appliedFilters: {},
        nextCursor: queries.length === 2 ? "more" : null,
      },
    });
  });
  await page.route(/\/api\/v1\/skills\/?$/, (route) =>
    route.fulfill({
      json: {
        data: {
          version: 1,
          createdAt: "2026-01-01T00:00:00Z",
          skills: [
            {
              id: "python",
              nameEn: "Python",
              nameZhTw: "Python",
              status: "active",
              description: "",
              redirectTo: null,
            },
          ],
          relations: [],
          trackSkills: [],
          aliases: [],
        },
      },
    }),
  );
  await page.goto("/warmup/");
  await expect(page.locator(".command-trigger")).toHaveAttribute("aria-keyshortcuts", /Control/);
  await page.locator("#warmup-action").fill("Built a report");
  await page.locator("#warmup-evidence").fill("Validated six files");
  const box = page.locator(".warmup-resume-line");
  await box.locator("summary").click();
  await box.getByRole("button", { name: "Combine action and result" }).click();
  const line = box.getByLabel("Edit resume line");
  await line.fill("使用Python處理資料 private-marker");
  const find = box.getByRole("button", { name: "Find roles from this line privately" });
  expect(queries).toEqual([]);
  await find.click();
  const retry = box.getByRole("button", { name: /Retry search/ });
  await expect(retry).toBeVisible();
  expect(queries).toEqual(["?limit=50"]);
  await retry.click();
  const card = box.getByRole("article");
  await expect(card).toContainText("Authored role");
  await expect(card.getByRole("link", { name: /Review public role/ })).toHaveAttribute(
    "target",
    "_blank",
  );
  await box.getByRole("button", { name: "Compare more public jobs" }).click();
  await expect(card).toHaveCount(2);
  await expect(card.last()).toContainText("Additional public role");
  await line.fill("private-marker");
  await expect(card).toHaveCount(0);
  await expect(find).toHaveAttribute("aria-expanded", "false");
  await find.click();
  await expect(box.getByText(/No required skill tags matched/)).toBeVisible();
  await expect(box.getByRole("link", { name: /Search jobs/ })).toHaveAttribute("href", "/jobs/");
  expect(queries.map((q) => Object.fromEntries(new URLSearchParams(q)))).toEqual([
    { limit: "50" },
    { limit: "50" },
    { limit: "50", cursor: "more" },
    { limit: "50" },
  ]);
  expect(leaks).toEqual([]);
});

test("career hints keep drafts private and link to the selected course and exercise", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/warmup/?path=data-engineering");
  const answer = page.locator("#warmup-action");
  await answer.fill("private-replay-marker");
  const hint = page.locator(".warmup-guide");
  await hint.locator("summary").click();
  await expect(hint).toContainText("distinct order IDs and revenue");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const link = hint.getByRole("link", { name: /DeepLearning.AI/ });
  await expect(link).toHaveAttribute("href", "/courses/?q=Data+Engineering");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  await expect(hint.getByRole("link", { name: /hands-on/ })).toHaveAttribute(
    "href",
    "/courses/data-pipeline-replay/",
  );
  await page.locator("#warmup-question").selectOption("2");
  await expect(hint.locator("p")).toBeHidden();
  await hint.locator("summary").click();
  await expect(hint).toContainText("one late event");
  await expect(hint.getByRole("link")).toHaveCount(1);
  await page.locator("#warmup-question").selectOption("0");
  await expect(answer).toHaveValue("private-replay-marker");
  await page.locator("#warmup-career").selectOption("");
  await expect(hint).toHaveCount(0);
  expect(requests.filter((url) => /private-replay-marker|api\/v1\/courses/.test(url))).toEqual([]);
});

test("keeps a decision report's language in the versioned warm-up without changing preferences", async ({
  context,
  page,
}) => {
  const requests = await setup(context, page);
  await page.evaluate(() => localStorage.setItem("rolefoundry.locale.v1", "en"));
  const target = "/warmup/?job=" + id + "&version=" + job.versionId + "&requirement=0";
  for (const language of ["zh-TW", "ja"]) {
    const tab = await context.newPage();
    await tab.goto(target + "#practice-" + language);
    await expect(tab.locator("html")).toHaveAttribute("lang", language);
    await expect(tab.getByText(job.requirements[0].text, { exact: true }).first()).toBeVisible();
    expect(await tab.evaluate(() => localStorage.getItem("rolefoundry.locale.v1"))).toBe("en");
    await tab.close();
  }
  await page.goto(target + "&requirement=1#practice-ja");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  expect(requests.every(({ path }) => !path.includes("practice-"))).toBe(true);
});
