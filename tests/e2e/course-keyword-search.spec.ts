import { fakePlayback, playbackHistory } from "../support/question-playback";
import { fakeVoice, voiceMetric } from "../support/voice-rehearsal";
import { test, expect, type Page, type Route } from "@playwright/test";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { courseSchema } from "../../src/modules/learning/model";
import { parseWarmupDraft } from "../../src/modules/outcomes/portable-warmup";
import { evidenceContextLimit } from "../../src/modules/profile/model";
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
test("keeps a guest course shortlist with private, version-aware work sample progress", async ({
  page,
  context,
}) => {
  const sample = {
    ...alpha,
    title: "Pydantic for LLM Workflows",
    url: "https://www.deeplearning.ai/courses/pydantic-for-llm-workflows",
    skills: ["agents", "python"],
    source: { ...alpha.source, isDemo: false },
  };
  let current = { ...sample, versionId: later.versionId, version: 2, revision: 2 };
  let detailRequests = 0;
  let retired = false;
  const respond = async (route: Route, url: URL) => {
    const detail = url.pathname.replace(/\/$/, "").endsWith(sample.id);
    if (detail) {
      detailRequests++;
      await route.fulfill({
        json: { data: retired ? { ...current, availability: "retired" } : current },
      });
    } else {
      await route.fulfill({
        json: result(url.searchParams.get("q") === "pydantic" ? [sample] : [beta]),
      });
    }
    return true;
  };
  await setup(page, respond);
  await context.route("**/api/v1/courses**", (route) =>
    respond(route, new URL(route.request().url())),
  );
  const writes: string[] = [];
  context.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/api/v1/") && request.method() !== "GET")
      writes.push(request.url());
  });
  await page.goto("/courses/?q=Pydantic");
  const save = page.getByRole("button", {
    name: "Shortlist Pydantic for LLM Workflows",
    exact: true,
  });
  await save.click();
  await expect(save).toHaveAttribute("aria-pressed", "true");
  expect(detailRequests).toBe(0);

  await page.goto("/courses/?q=Beta");
  const list = page
    .locator("details")
    .filter({ has: page.getByText("Course shortlist (1/6)", { exact: true }) });
  await list.locator(":scope > summary").click();
  const work = list.getByRole("link", { name: "Build an interview work sample", exact: true });
  await expect(work).toHaveAttribute(
    "href",
    `/warmup/?course=${sample.id}&courseVersion=${current.versionId}&workSample=1`,
  );
  await work.click();
  await expect(
    page.getByRole("heading", { name: "Compare JSON parsing and strict validation" }),
  ).toBeVisible();

  const mark = page.getByRole("button", { name: "Mark rehearsal complete" });
  const action = page.getByLabel("Your own actions and reasoning");
  const evidence = page.getByLabel("Outcome and supporting evidence");
  const privateAction = "I built two validation paths for a fictional support queue.";
  const privateEvidence = "The strict schema caught three malformed replies.";
  await expect(mark).toBeDisabled();
  await action.fill(privateAction);
  await expect(mark).toBeDisabled();
  await evidence.fill(privateEvidence);
  await mark.click();
  await expect(page.getByText(/Rehearsal recorded in this browser/)).toBeVisible();
  const shortcut = page.getByRole("link", { name: /Open course shortlist/ });
  await expect(shortcut).toHaveAttribute("href", "/courses/#course-shortlist");
  const opened = page.waitForEvent("popup");
  await shortcut.click();
  const returned = await opened;
  const returnedList = returned.locator("#course-shortlist");
  await expect(returnedList.getByText("Rehearsal recorded", { exact: true })).toBeVisible();
  await expect(action).toHaveValue(privateAction);
  await expect(evidence).toHaveValue(privateEvidence);
  const storage = await returned.evaluate(() =>
    localStorage.getItem("rolefoundry:course-shortlist:v1"),
  );
  expect(storage).not.toContain(privateAction);
  expect(storage).not.toContain(privateEvidence);
  expect(JSON.parse(storage!)).toEqual([
    {
      id: current.id,
      title: current.title,
      rehearsal: { versionId: current.versionId, version: current.version },
    },
  ]);
  await returned.reload();
  await expect(returnedList.getByText("Rehearsal recorded", { exact: true })).toBeVisible();
  await returnedList.getByRole("button", { name: /Undo rehearsal for/ }).click();
  await expect(returnedList.getByText("Rehearsal recorded", { exact: true })).toHaveCount(0);
  await expect(mark).toBeEnabled();
  await mark.click();
  await expect(returnedList.getByText("Rehearsal recorded", { exact: true })).toBeVisible();

  current = { ...current, versionId: beta.versionId, version: 3, revision: 3 };
  await returned.reload();
  await expect(
    returnedList.getByText("This course was updated. Rehearse the current version."),
  ).toBeVisible();
  await expect(returnedList.getByText("Rehearsal recorded", { exact: true })).toHaveCount(0);
  await expect(
    returnedList.getByRole("link", { name: "Build an interview work sample" }),
  ).toHaveAttribute(
    "href",
    `/warmup/?course=${sample.id}&courseVersion=${current.versionId}&workSample=1`,
  );
  const refreshed = await context.newPage();
  await refreshed.goto(
    `/warmup/?course=${sample.id}&courseVersion=${current.versionId}&workSample=1`,
  );
  await refreshed
    .getByLabel("Your own actions and reasoning")
    .fill("I reran strict validation against the updated fixture.");
  await refreshed
    .getByLabel("Outcome and supporting evidence")
    .fill("I confirmed how the new input is rejected.");
  await refreshed.getByRole("button", { name: "Mark rehearsal complete" }).click();
  await expect(
    page.getByText("This course was updated. Rehearse the current version."),
  ).toBeVisible();
  await expect(mark).toHaveCount(0);
  await expect(returnedList.getByText("Rehearsal recorded", { exact: true })).toBeVisible();
  await refreshed.close({ runBeforeUnload: false });
  await returned.close();
  await evidence.fill("");
  await action.fill("");
  retired = true;
  await page.goto("/courses/?q=Beta");
  await list.locator(":scope > summary").click();
  await expect(list.getByText("This course is no longer available.")).toBeVisible();
  await expect(work).toHaveCount(0);
  await list.getByRole("button", { name: /^Remove Pydantic/ }).click();
  await expect(list).toHaveCount(0);
  await page.reload();
  await expect(list).toHaveCount(0);
  expect(writes).toEqual([]);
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
  const guide = page.getByRole("link", { name: /^Andrew Ng’s guide to building an AI career/ });
  await expect(guide).toHaveAttribute(
    "href",
    "https://info.deeplearning.ai/how-to-build-a-career-in-ai-book",
  );
  await expect(guide).toHaveAttribute("rel", "noopener noreferrer");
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
const projects = [
  [
    "advanced-rag-pipeline",
    "Build a RAG evaluation report",
    "Building and Evaluating Advanced RAG",
    "rag",
    "rag evaluation",
    "rag-evaluation",
  ],
  [
    "agent-evaluation",
    "Build an agent evaluation report",
    "Evaluating AI Agents",
    "evaluation",
    "agent evaluation",
    "agent-evaluation",
  ],
  [
    "validate-llm-output",
    "Build an LLM output validation work sample",
    "Pydantic for LLM Workflows",
    "agents",
    "structured output",
    "structured-llm-outputs",
  ],
  [
    "pytorch-classifier",
    "Evaluate a PyTorch image classifier",
    "PyTorch for Deep Learning",
    "evaluation",
    "pytorch",
    "pytorch",
  ],
  [
    "feature-validation",
    "Test an AI feature against its specification",
    "Spec-Driven Development with Coding Agents",
    "product",
    "spec-driven development",
    "feature-validation",
  ],
  [
    "python-csv",
    "Audit a CSV export with Python",
    "AI Python for Beginners",
    "python",
    "python",
    "python-files",
  ],
  [
    "sql-analytics",
    "Build a Data Analyst SQL report",
    "Data Analytics",
    "sql",
    "sql analytics",
    "sql-analytics",
  ],
] as const;

for (const [slug, title, course, skill, query, topic] of projects) {
  test(`publishes the ${slug} work sample with shareable search metadata`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const roleReads: URL[] = [];
    await page.route("**/api/v1/jobs/?**", (route) => {
      roleReads.push(new URL(route.request().url()));
      return route.fulfill({
        json: {
          data: [],
          nextCursor: null,
          revision: 1,
          recipe: "lexical-v1",
          appliedFilters: {},
          counts: {},
        },
      });
    });
    const path = `/courses/practice/${slug}/`;
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Completion criteria", exact: true }),
    ).toBeVisible();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      `https://rolefoundry.vercel.app${path}`,
    );
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      "content",
      `${course} · Interview Project`,
    );
    await expect(
      page.getByRole("link", { name: "Find the course in the catalog" }),
    ).toHaveAttribute("href", `/courses/?${new URLSearchParams({ q: course })}`);
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Download project brief (Markdown)" }).click(),
    ]);
    expect(download.suggestedFilename()).toBe(`rolefoundry-${slug}-brief.md`);
    const brief = await readFile((await download.path())!, "utf8");
    expect(brief).toContain(`# ${title}\n`);
    for (const heading of [
      "Practice prompt",
      "Completion criteria",
      "Interview rehearsal question",
    ]) {
      const text = await page
        .getByRole("heading", { name: heading, exact: true })
        .locator("+ p")
        .innerText();
      expect(brief).toContain(`## ${heading}\n\n${text}\n`);
    }
    expect(brief).toContain("## Project notes\n");
    expect(roleReads).toEqual([]);
    const related = page.locator("details.learning-role-matches");
    await related.locator("summary").click();
    await expect(
      related.getByRole("link", { name: "Use this topic in job radar" }),
    ).toHaveAttribute("href", `/radar/?from=learning&topic=${topic}`);
    await expect
      .poll(() =>
        roleReads
          .map((url) => url.searchParams.get("requiredSkill") ?? url.searchParams.get("q"))
          .sort(),
      )
      .toEqual([skill, query].sort());
    expect(
      roleReads.every((url) => url.searchParams.get("freshness") === "recent-validation"),
    ).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      390,
    );
  });
}

test("downloads a project brief in the selected language", async ({ page }) => {
  const translations = [
    ["zh-TW", "下載作品練習說明（Markdown）", "製作 RAG 評估報告", "作品筆記"],
    ["ja", "課題ガイドをダウンロード（Markdown）", "RAG の評価レポートを作る", "プロジェクトメモ"],
  ] as const;
  for (const [locale, button, title, notes] of translations) {
    await page.goto("/courses/practice/advanced-rag-pipeline/");
    await page.evaluate((value) => localStorage.setItem("rolefoundry.locale.v1", value), locale);
    await page.reload();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: button }).click(),
    ]);
    const brief = await readFile((await download.path())!, "utf8");
    expect(brief).toContain(`# ${title}\n`);
    expect(brief).toContain(`## ${notes}\n`);
  }
});

test("keeps verified DeepLearning.AI enrollment available from the catalog, shortlist and practice", async ({
  page,
  context,
}) => {
  const source = { ...alpha.source, isDemo: false };
  const machineLearning = {
    ...resource(11, "Machine Learning Specialization"),
    url: "https://www.deeplearning.ai/specializations/machine-learning/",
    source,
  };
  const analytics = {
    ...resource(12, "Data Analytics"),
    url: "https://www.deeplearning.ai/specializations/data-analytics",
    source,
  };
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page, async (route) => {
    await route.fulfill({
      json: result([
        machineLearning,
        analytics,
        { ...resource(13, "Unmatched reviewed course"), source },
        { ...resource(14, "Unreviewed exact course"), url: machineLearning.url },
        {
          ...resource(15, "Uncertain exact course"),
          source,
          url: analytics.url,
          availability: "uncertain",
        },
      ]),
    });
    return true;
  });
  const partnerRequests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).hostname === "www.coursera.org") partnerRequests.push(request.url());
  });
  await page.goto("/courses/");
  const card = (title: string) =>
    page.locator("article.learning-card").filter({
      has: page.getByRole("heading", { name: title, exact: true }),
    });
  const access = "Video, lab and credential access";
  const enrollment = /^View enrollment on Coursera/;
  for (const [course, link] of [
    [machineLearning, "https://www.coursera.org/specializations/machine-learning-introduction"],
    [analytics, "https://www.coursera.org/professional-certificates/data-analytics"],
  ] as const) {
    const item = card(course.title);
    const official = item.getByRole("link", { name: /^Explore on DeepLearning\.AI/ });
    await expect(official).toHaveAttribute(
      "href",
      course.url + "?utm_source=rolefoundry&utm_medium=referral&utm_campaign=course_catalog",
    );
    await expect(official).toHaveAttribute("target", "_blank");
    await expect(official).toHaveAttribute("rel", "noopener noreferrer");
    await item.getByText(access, { exact: true }).click();
    const partner = item.getByRole("link", { name: enrollment });
    await expect(partner).toHaveAttribute("href", link);
    await expect(partner).toHaveAttribute("rel", "noopener noreferrer");
    await expect(partner).toHaveAttribute("target", "_blank");
  }
  await card("Unmatched reviewed course").getByText(access, { exact: true }).click();
  await expect(page.getByRole("link", { name: enrollment })).toHaveCount(2);
  await expect(
    page.locator('article.learning-card a[href^="https://www.coursera.org/"]'),
  ).toHaveCount(2);
  expect(partnerRequests).toEqual([]);

  const partnerUrl = "https://www.coursera.org/specializations/machine-learning-introduction";
  let retired = false;
  await page.route(new RegExp(`/api/v1/courses/${machineLearning.id}/?$`), (route) =>
    route.fulfill({
      json: { data: retired ? { ...machineLearning, availability: "retired" } : machineLearning },
    }),
  );
  await context.route(partnerUrl, (route) => route.fulfill({ body: "Enrollment page fixture" }));
  await card(machineLearning.title)
    .getByRole("button", { name: `Shortlist ${machineLearning.title}` })
    .click();
  const shortlist = page.locator("#course-shortlist");
  await shortlist.locator("summary").click();
  const partner = shortlist.getByRole("link", { name: enrollment });
  await expect(partner).toHaveAttribute("href", partnerUrl);
  await expect(shortlist.getByRole("link", { name: /Open official resource/ })).toHaveAttribute(
    "href",
    machineLearning.url + "?utm_source=rolefoundry&utm_medium=referral&utm_campaign=course_catalog",
  );
  await shortlist.getByRole("link", { name: "Practice with this course" }).click();

  const exercise = page.getByRole("region", { name: "Reviewed course exercise" });
  const evidence = page.getByLabel("Outcome and supporting evidence");
  const draft = "Notes I am keeping in this practice tab.";
  await evidence.fill(draft);
  await expect(exercise.locator('a[href^="https://www.deeplearning.ai/"]')).toHaveAttribute(
    "href",
    machineLearning.url + "?utm_source=rolefoundry&utm_medium=referral&utm_campaign=course_practice",
  );
  const request = context.waitForEvent("request", (event) => event.url() === partnerUrl);
  const opened = page.waitForEvent("popup");
  await exercise.getByRole("link", { name: enrollment }).click();
  const provider = await opened;
  await expect(provider).toHaveURL(partnerUrl);
  expect((await (await request).allHeaders()).referer).toBeUndefined();
  await provider.close();
  await expect(evidence).toHaveValue(draft);

  retired = true;
  await page.goto("/courses/#course-shortlist");
  await expect(shortlist.getByText("This course is no longer available.")).toBeVisible();
  await expect(shortlist.getByRole("link")).toHaveCount(0);
});

test("copies work sample talking points without sending or saving the notes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const sample = {
    ...alpha,
    title: "Pydantic for LLM Workflows",
    url: "https://www.deeplearning.ai/courses/pydantic-for-llm-workflows",
    skills: ["agents", "python"],
    source: { ...alpha.source, isDemo: false },
  };
  await page.route(new RegExp(`/api/v1/courses/${sample.id}/?$`), (route) =>
    route.fulfill({ json: { data: sample } }),
  );
  await page.addInitScript(() => {
    let cursor = 0;
    Object.defineProperty(navigator, "clipboard", {
      value: {
        async writeText(text: string) {
          if (cursor++) throw Error("Clipboard permission denied");
          window.dispatchEvent(new CustomEvent("work-sample-test-copy", { detail: text }));
        },
      },
    });
  });
  const writes: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "GET" && new URL(request.url()).pathname.startsWith("/api/v1/"))
      writes.push(request.url());
  });
  await page.goto(`/warmup/?course=${sample.id}&courseVersion=${sample.versionId}&workSample=1`);
  await page.getByText("Prepare interview talking points", { exact: true }).click();
  const points = page.getByRole("textbox", { name: "Interview talking points", exact: true });
  await expect(points).toHaveCount(0);
  const action = "I compared two validators on synthetic inputs.";
  const evidence = "Both caught missing fields; I did not test deeply nested inputs.";
  await page.getByLabel("Your own actions and reasoning").fill(action);
  await expect(points).toHaveCount(0);
  const result = page.getByLabel("Outcome and supporting evidence");
  await result.fill(evidence);
  await expect(points).toHaveValue(
    `Your own actions and reasoning\n${action}\n\nOutcome and supporting evidence\n${evidence}`,
  );
  await page.evaluate(() => {
    window.addEventListener(
      "work-sample-test-copy",
      (event) => {
        document.body.dataset.talkingPointsCopy = (event as CustomEvent<string>).detail;
      },
      { once: true },
    );
  });
  const button = page.getByRole("button", { name: "Copy interview talking points" });
  await button.click();
  await expect(page.getByText("Copied to clipboard", { exact: true })).toBeVisible();
  expect(await page.locator("body").getAttribute("data-talking-points-copy")).toBe(
    await points.inputValue(),
  );
  await result.fill(evidence + " Next time I will add nested examples.");
  await expect(page.getByText("Copied to clipboard", { exact: true })).toHaveCount(0);
  await button.click();
  await expect(page.getByText("Select and copy the talking points manually.")).toBeVisible();
  expect(await points.inputValue()).toContain("Next time I will add nested examples.");
  for (const [language, label, actionLabel, evidenceLabel] of [
    ["中文 繁體中文", "面試口述重點", "你採取的行動與理由", "結果與支持證據"],
    ["日本語 日本語", "面接で話す要点", "自分の行動と判断の理由", "結果と裏付けとなる根拠"],
  ]) {
    await page.getByRole("button", { name: language, exact: true }).click();
    await expect(page.getByRole("textbox", { name: label, exact: true })).toHaveValue(
      `${actionLabel}
${action}

${evidenceLabel}
${evidence} Next time I will add nested examples.`,
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      390,
    );
  }
  const browserStorage = await page.evaluate(() =>
    JSON.stringify({ ...localStorage, ...sessionStorage }),
  );
  expect(browserStorage).not.toContain(action);
  expect(browserStorage).not.toContain(evidence);
  expect(writes).toEqual([]);
});

test("copies a blank question template from course practice", async ({ context, page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const reviewed = {
    ...alpha,
    url: "https://www.deeplearning.ai/courses/building-evaluating-advanced-rag",
    source: { ...alpha.source, isDemo: false },
  };
  const forum =
    "https://community.deeplearning.ai/c/short-course-q-a/building-and-evaluating-advanced-rag-applications/402";
  await page.route(new RegExp(`/api/v1/courses/${reviewed.id}/?$`), (route) =>
    route.fulfill({ json: { data: reviewed } }),
  );
  await context.route(forum, (route) => route.fulfill({ body: "Official forum fixture" }));
  await page.addInitScript(() => {
    let writes = 0;
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) => {
          if (writes++ > 0) throw Error("Clipboard permission changed");
          sessionStorage.setItem("course-feedback-clipboard-test", text);
        },
      },
    });
  });
  await page.goto(`/warmup/?course=${reviewed.id}&courseVersion=${reviewed.versionId}`);
  const exercise = page.getByRole("region", { name: "Reviewed course exercise" });
  const note = page.getByLabel("Outcome and supporting evidence");
  const privateNote = "These draft results are private.";
  await note.fill(privateNote);
  await exercise.getByText("Prepare a question for the community", { exact: true }).click();
  const template = exercise.getByRole("textbox", { name: "Community question template" });
  await expect(template).toHaveValue(/baseline, input and cases/);
  const copy = exercise.getByRole("button", { name: "Copy question template" });
  await copy.click();
  await expect(exercise.getByRole("status")).toHaveText("Copied to clipboard");
  const copied = await page.evaluate(() =>
    sessionStorage.getItem("course-feedback-clipboard-test"),
  );
  expect(copied).toBe(await template.inputValue());
  expect(copied).not.toContain(privateNote);
  await copy.click();
  await expect(exercise.getByRole("status")).toHaveText(
    "Select and copy the template text manually.",
  );
  const requested = context.waitForEvent("request", (request) => request.url() === forum);
  const opened = page.waitForEvent("popup");
  await exercise.getByRole("link", { name: /^DeepLearning.AI course Q&A/ }).click();
  const discussion = await opened;
  await expect(discussion).toHaveURL(forum);
  expect((await (await requested).allHeaders()).referer).toBeUndefined();
  await discussion.close();
  await expect(note).toHaveValue(privateNote);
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

test("guides a single RAG portfolio project through reviewed lessons", async ({ page }) => {
  const baseline = {
    ...alpha,
    title: "Building and Evaluating Advanced RAG",
    url: "https://www.deeplearning.ai/courses/building-evaluating-advanced-rag",
    source: { ...alpha.source, isDemo: false },
  };
  const rerank = {
    ...later,
    title: "Advanced Retrieval for AI with Chroma",
    url: "https://www.deeplearning.ai/courses/advanced-retrieval-for-ai",
    source: { ...later.source, isDemo: false },
  };
  const evals = {
    ...beta,
    title: "Automated Testing for LLMOps",
    url: "https://www.deeplearning.ai/courses/automated-testing-llmops",
    skills: ["evaluation"],
    source: { ...beta.source, isDemo: false },
  };
  const searches: string[] = [];
  let evalLookupFailed = true;
  await setup(page, async (route, url) => {
    if (url.pathname.replace(/\/$/, "").endsWith(baseline.id)) {
      await route.fulfill({ json: { data: baseline } });
      return true;
    }
    const query = url.searchParams.get("q");
    if (!query) {
      await route.fulfill({ json: result([]) });
      return true;
    }
    searches.push(query);
    if (query === evals.title && evalLookupFailed) {
      await route.fulfill({
        status: 503,
        json: { error: { code: "RF_UNAVAILABLE", message: "Unavailable" } },
      });
      return true;
    }
    const matches = [baseline, rerank, evals].filter((course) => course.title === query);
    if (query === rerank.title) {
      // A similarly named demo and a different official course must never win the exact match.
      matches.unshift(
        { ...rerank, id: beta.id, source: beta.source },
        { ...baseline, title: "Wrong retrieval course" },
      );
    }
    await route.fulfill({ json: result(matches) });
    return true;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/courses/");
  const path = page.locator("#rag-portfolio-path");
  const summary = path.locator(":scope > summary");
  await expect(summary).toHaveText("Build a RAG portfolio project");
  await expect(path).not.toHaveAttribute("open", "");
  expect(searches).toEqual([]);
  await summary.click();
  const stages = path.locator(".learning-portfolio-steps > li");
  await expect(stages).toHaveCount(3);
  await expect(stages.nth(0)).toContainText("Advanced RAG Pipeline");
  await expect(stages.nth(0)).toContainText("Hands-on practice · 15 min");
  await expect(stages.nth(1)).toContainText("Cross-encoder re-ranking");
  await expect(stages.nth(1)).toContainText("Hands-on practice · 24 min");
  await expect(stages.nth(1)).not.toContainText("Wrong retrieval course");
  await expect(stages.nth(2)).toContainText("The reviewed lesson is unavailable");
  await expect(stages.nth(2)).toContainText("or the hardest case if they agree");
  evalLookupFailed = false;
  await path.getByRole("button", { name: "Retry course suggestions" }).click();
  await expect(stages.nth(2)).toContainText("Automating Model-Graded Evals");
  await expect(stages.nth(2)).toContainText("Hands-on practice · 23 min");
  await expect(stages.nth(2).getByRole("link")).toHaveAttribute("href", evals.url);

  await page.getByRole("button", { name: "中文 繁體中文", exact: true }).click();
  await expect(summary).toHaveText("做一個 RAG 作品集專案");
  await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
  await expect(summary).toHaveText("RAG のポートフォリオ作品を作る");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "EN English", exact: true }).click();

  await path.getByRole("link", { name: "Open the RAG work sample template" }).click();
  await expect(page).toHaveURL(/\/warmup\/.*workSample=1/);
  await expect(page.getByRole("heading", { name: "Build a RAG evaluation report" })).toBeVisible();
  await page.goto("/courses/#rag-portfolio-path");
  await expect(path).toHaveAttribute("open", "");
  await expect(stages.nth(2)).toContainText("Automating Model-Graded Evals");
});

test("compares paired benchmark outcomes and exports the observed evidence", async ({ page }) => {
  await setup(page, async (route) => {
    await route.fulfill({ json: result([]) });
    return true;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/courses/#rag-portfolio-path");
  const worksheet = page.locator("details.learning-rag-benchmark");
  await worksheet.locator(":scope > summary").click();
  const score = (question: number, version: string) =>
    worksheet.getByRole("combobox", { name: `Question ${question} ${version}`, exact: true });
  await score(1, "Baseline").selectOption("supported");
  await expect(worksheet.getByRole("status")).toHaveText(
    "0 of 6 questions scored in both versions",
  );
  const portfolioDraft = worksheet.getByRole("button", { name: "Download portfolio draft (JSON)" });
  await expect(portfolioDraft).toBeDisabled();
  await score(1, "Reranked").selectOption("unsupported");
  await score(6, "Baseline").selectOption("supported");
  await score(6, "Reranked").selectOption("abstained");
  await expect(worksheet.getByRole("status")).toContainText(
    "Baseline passed 1 of 2. Reranked passed 1 of 2. Regressions: 1.",
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const waiting = page.waitForEvent("download");
  await worksheet.getByRole("button", { name: "Download benchmark results" }).click();
  const download = await waiting;
  expect(download.suggestedFilename()).toBe("rolefoundry-rag-benchmark.txt");
  const exported = await readFile((await download.path())!, "utf8");
  expect(exported).toContain("2 of 6 questions scored in both versions");
  expect(exported).toContain(
    "Question 6\nExpected outcome · Abstained\nBaseline · Supported answer\nReranked · Abstained",
  );
  await score(3, "Baseline").selectOption("supported");
  const draftWait = page.waitForEvent("download");
  await portfolioDraft.click();
  const draft = await draftWait;
  expect(draft.suggestedFilename()).toBe("rolefoundry-rag-portfolio-draft.json");
  const payload = JSON.parse(await readFile((await draft.path())!, "utf8"));
  expect(payload).toMatchObject({
    format: "rolefoundry-interview-warmup",
    version: 1,
    role: null,
    fields: { action: "", next: "" },
    checked: [],
  });
  expect(payload.fields.evidence).toContain("Baseline passed 1 of 2. Reranked passed 1 of 2.");
  expect(payload.fields.evidence).not.toContain("Question 3");
  expect(payload.fields.evidence).toContain("Question 6");
  await worksheet.getByText("Prepare a GitHub README", { exact: true }).click();
  const readmeButton = worksheet.getByRole("button", { name: "Download GitHub README (.md)" });
  await expect(readmeButton).toBeDisabled();
  const setupNote = "Kept the corpus fixed and added a <reranker>.";
  const nextNote = "Check the regression on Question 1 with a larger evaluation set.";
  await worksheet.getByLabel("What changed between the runs?", { exact: true }).fill(setupNote);
  await expect(readmeButton).toBeDisabled();
  await worksheet
    .getByLabel("What failed or remains uncertain? What will you test next?", { exact: true })
    .fill(nextNote);
  const readmeWait = page.waitForEvent("download");
  await readmeButton.click();
  const readme = await readmeWait;
  expect(readme.suggestedFilename()).toBe("README.md");
  const markdown = await readFile((await readme.path())!, "utf8");
  expect(markdown).toContain("# RAG reranking benchmark");
  expect(markdown).toContain("Self-recorded practice ratings");
  expect(markdown).toContain("2 of 6 questions scored in both versions");
  expect(markdown).toContain("Regressions: 1");
  expect(markdown).toContain("| Question 6 | Abstained | Supported answer | Abstained |");
  expect(markdown).not.toContain("Question 3");
  expect(markdown).toContain(String.raw`Kept the corpus fixed and added a \<reranker\>.`);
  expect(markdown).toContain(nextNote);
  expect(markdown).toContain("https://www.deeplearning.ai/courses/building-evaluating-advanced-rag");
  const authoredDraftWait = page.waitForEvent("download");
  await portfolioDraft.click();
  const authoredDraft = JSON.parse(await readFile((await (await authoredDraftWait).path())!, "utf8"));
  expect(authoredDraft.fields).toMatchObject({ action: setupNote, next: nextNote });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await score(1, "Reranked").selectOption("");
  await expect(worksheet.getByRole("status")).toContainText(
    "Baseline passed 0 of 1. Reranked passed 1 of 1. Regressions: 0.",
  );
});

test("resumes a benchmark from a local checkpoint without replacing work until confirmed", async ({
  page,
}) => {
  const writes: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (request.method() !== "GET" && path.startsWith("/api/v1/")) writes.push(path);
  });
  await setup(page, async (route) => {
    await route.fulfill({ json: result([]) });
    return true;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  const worksheet = page.locator("details.learning-rag-benchmark");
  const checkpoint = worksheet.locator("details.learning-rag-checkpoint");
  const score = (question: number, version: string) =>
    worksheet.getByRole("combobox", { name: `Question ${question} ${version}`, exact: true });

  await page.goto("/courses/#rag-portfolio-path");
  await worksheet.locator(":scope > summary").click();
  await checkpoint.locator("summary").click();
  const save = checkpoint.getByRole("button", { name: "Download worksheet checkpoint (JSON)" });
  await expect(save).toBeDisabled();
  await score(1, "Baseline").selectOption("unsupported");
  await score(1, "Reranked").selectOption("supported");
  await score(6, "Baseline").selectOption("abstained");
  const waiting = page.waitForEvent("download");
  await save.click();
  const download = await waiting;
  expect(download.suggestedFilename()).toBe("rolefoundry-rag-checkpoint.json");
  const draft = await readFile((await download.path())!);
  expect(JSON.parse(draft.toString()).results["6"]).toEqual({ baseline: "abstained" });

  await page.reload();
  await worksheet.locator(":scope > summary").click();
  await checkpoint.locator("summary").click();
  await expect(score(1, "Baseline")).toHaveValue("");
  await score(2, "Baseline").selectOption("supported");
  await worksheet.getByText("Prepare a GitHub README", { exact: true }).click();
  const setupNote = worksheet.getByRole("textbox", {
    name: "What changed between the runs?",
    exact: true,
  });
  await setupNote.fill("Keep this note when restoring a legacy checkpoint.");
  const picker = checkpoint.getByLabel("Worksheet checkpoint file");
  await picker.setInputFiles({
    name: "portfolio.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ version: 1, format: "rolefoundry-interview-warmup" })),
  });
  await expect(checkpoint.getByRole("alert")).toBeVisible();
  await expect(score(2, "Baseline")).toHaveValue("supported");
  await picker.setInputFiles({
    name: "rolefoundry-rag-checkpoint.json",
    mimeType: "application/json",
    buffer: draft,
  });
  await expect(checkpoint.getByRole("status")).toContainText("1 fully scored · 1 partially scored");
  await expect(score(2, "Baseline")).toHaveValue("supported");
  await expect(checkpoint.getByText("Restoring ratings from this file keeps your current notes.")).toBeVisible();
  await checkpoint.getByRole("button", { name: "Replace ratings with checkpoint" }).click();
  await expect(setupNote).toHaveValue("Keep this note when restoring a legacy checkpoint.");
  await expect(score(1, "Reranked")).toHaveValue("supported");
  await expect(score(2, "Baseline")).toHaveValue("");
  await expect(score(6, "Baseline")).toHaveValue("abstained");
  expect(writes).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("opens and shares a standalone RAG project in the public course workspace", async ({
  page,
}) => {
  await setup(page, async (route) => {
    await route.fulfill({ json: result([]) });
    return true;
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: () => Promise.reject(new Error("Clipboard blocked")) },
    });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/courses/rag-project/");
  const main = page.locator(".learning-workspace");
  const guide = main.locator("section#rag-portfolio-path");
  await expect(
    main.getByRole("heading", { name: "Build a RAG portfolio project", exact: true }),
  ).toBeVisible();
  await expect(guide.getByRole("heading", { name: "RAG project steps" })).toBeVisible();
  await expect(guide.locator(".learning-portfolio-steps > li")).toHaveCount(3);
  await expect(guide.getByText("RAG benchmark worksheet", { exact: true })).toBeVisible();

  const starter = guide.locator(".learning-rag-starter");
  await starter.getByText("Try the RAG starter dataset", { exact: true }).click();
  await starter.getByText("Preview documents and questions", { exact: true }).click();
  await expect(starter.getByText("This question should go unanswered.")).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await starter.getByRole("button", { name: "Download RAG starter dataset (JSON)" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("rolefoundry-rag-starter.json");
  const dataset = JSON.parse(await readFile((await download.path())!, "utf8"));
  expect(dataset).toMatchObject({
    format: "rolefoundry-rag-starter",
    fictional: true,
    locale: "en",
  });
  expect(dataset.documents).toHaveLength(3);
  expect(dataset.cases).toHaveLength(6);
  expect(dataset.cases[5]).toMatchObject({ id: 6, expected: "abstained", reference: null });

  await main.getByRole("button", { name: "Copy project link" }).click();
  const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
  expect(new URL(canonical!).pathname).toBe("/courses/rag-project/");
  const fallback = main.getByLabel("Project link", { exact: true });
  await expect(fallback).toHaveValue(canonical!);
  await expect(fallback).toBeFocused();

  await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
  await expect(
    main.getByRole("heading", { name: "RAG のポートフォリオ作品を作る", exact: true }),
  ).toBeVisible();
  await expect(starter.getByText("RAG の入門用データセットを試す", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "EN English", exact: true }).click();
  await main.getByRole("link", { name: "Course resources", exact: true }).click();
  await expect(page).toHaveURL(/\/courses\/$/);
  const embedded = page.locator("details#rag-portfolio-path");
  await embedded.locator(":scope > summary").click();
  await expect(embedded.getByRole("link", { name: "Open the RAG project guide" })).toHaveAttribute(
    "href",
    "/courses/rag-project/",
  );
});

test("compares inference workloads and exports the selected benchmark plan", async ({ page }) => {
  await setup(page, async (route) => {
    await route.fulfill({ json: result([]) });
    return true;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/courses/");
  await page.getByRole("link", { name: "Compare LLM inference configurations" }).click();
  await expect(page).toHaveURL(/\/courses\/vllm-benchmark\/$/);
  const benchmark = page.getByRole("region", { name: "Fictional inference benchmark", exact: true });
  await expect(benchmark.getByRole("link", { name: /^Fast & Efficient LLM Inference/ })).toHaveAttribute(
    "href",
    "https://www.deeplearning.ai/courses/fast-and-efficient-llm-inference-with-vllm/",
  );
  const decision = benchmark.getByRole("status");
  await expect(decision).toContainText("Best fit for these limits: Baseline");
  const workload = benchmark.getByLabel("Target workload");
  await workload.selectOption("quality");
  await expect(decision).toContainText("No configuration meets both limits.");
  await workload.selectOption("batch");
  await expect(decision).toContainText("Best fit for these limits: Larger batches");
  await expect(benchmark.getByRole("row", { name: /Aggressive quantization/ })).toContainText("No");
  const downloading = page.waitForEvent("download");
  await benchmark.getByRole("button", { name: "Download portfolio draft (JSON)" }).click();
  const draft = parseWarmupDraft(await readFile((await (await downloading).path())!));
  expect(draft).toMatchObject({
    course: { title: "Fast & Efficient LLM Inference with vLLM" },
    fields: {
      evidence: expect.stringContaining("Best fit for these limits: Larger batches"),
      next: expect.stringContaining("Change one setting"),
    },
  });
  expect(draft.fields.evidence).toContain("Fictional inference benchmark");
  await expect(page.getByRole("link", { name: "Find recent roles mentioning vLLM" }))
    .toHaveAttribute("href", "/jobs/?q=vllm&freshness=recent-validation");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("reviews agent traces and downloads their rubric from the public learning workspace", async ({
  page,
}) => {
  await setup(page, async (route) => {
    await route.fulfill({ json: result([]) });
    return true;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/courses/");
  await page.getByRole("link", { name: "Practice evaluating AI agents", exact: true }).click();
  await expect(page).toHaveURL(/\/courses\/agent-evaluation\/$/);
  await expect(page.getByRole("link", { name: /^Evaluating AI Agents/ })).toHaveAttribute(
    "href",
    "https://www.deeplearning.ai/courses/evaluating-ai-agents/",
  );
  const worksheet = page.getByRole("region", { name: "Agent trace worksheet" });
  const check = worksheet.getByRole("button", { name: "Check trace labels" });
  const trace = (number: number) => worksheet.getByLabel(`First issue in trace ${number}`);
  await expect(check).toBeDisabled();
  await trace(1).selectOption("route");
  await trace(2).selectOption("argument");
  await trace(3).selectOption("pass");
  await trace(4).selectOption("pass");
  await check.click();
  await expect(worksheet.getByRole("status")).toContainText(
    "3 of 4 trace labels match the rubric.",
  );
  await expect(
    worksheet.getByText("The final answer contradicts the result.", { exact: false }),
  ).toBeVisible();
  await expect(worksheet.getByRole("link", { name: "Back to interview practice task" })).toHaveCount(0);
  const reviewDownload = page.waitForEvent("download");
  await worksheet.getByRole("button", { name: "Download your trace review" }).click();
  const savedReview = await reviewDownload;
  expect(savedReview.suggestedFilename()).toBe("rolefoundry-agent-trace-review.txt");
  const reviewText = await readFile((await savedReview.path())!, "utf8");
  expect(reviewText).toContain("Fictional agent trace review");
  expect(reviewText).toContain("3 of 4 trace labels match the rubric.");
  expect(reviewText).toContain("Your selection: Meets the requirement\nRubric: Unsupported final answer");
  await trace(3).selectOption("claim");
  await expect(worksheet.getByRole("status")).toBeEmpty();
  await check.click();
  await expect(worksheet.getByRole("status")).toContainText(
    "4 of 4 trace labels match the rubric.",
  );

  await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "AI エージェントの評価を練習する" }),
  ).toBeVisible();
  const waiting = page.waitForEvent("download");
  await page.getByRole("button", { name: "実行記録のテストケースをダウンロード（JSON）" }).click();
  const download = await waiting;
  expect(download.suggestedFilename()).toBe("rolefoundry-agent-evaluation.json");
  const dataset = JSON.parse(await readFile((await download.path())!, "utf8"));
  expect(dataset).toMatchObject({
    format: "rolefoundry-agent-evaluation",
    locale: "ja",
    fictional: true,
  });
  expect(dataset.cases.map(({ expected }: { expected: string }) => expected)).toEqual([
    "route",
    "argument",
    "claim",
    "pass",
  ]);
  expect(JSON.stringify(dataset)).not.toContain("selected");
  const exportingDraft = page.waitForEvent("download");
  await page.getByRole("button", { name: "ポートフォリオの下書きをダウンロード（JSON）", exact: true }).click();
  const draft = parseWarmupDraft(await readFile((await (await exportingDraft).path())!));
  expect(draft).toMatchObject({
    locale: "ja",
    version: 2,
    course: { title: "Evaluating AI Agents", lesson: "Adding structure to your evaluations" },
  });
  expect(draft.fields.evidence).toContain("架空のエージェント実行記録のレビュー");
  expect(draft.fields.evidence.length).toBeLessThan(evidenceContextLimit - 150);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "EN English", exact: true }).click();
  const warmup = worksheet.getByRole("link", { name: "Rehearse these trace results" });
  await expect(warmup).toHaveAttribute("href", "/warmup/?traceReview=route%2Cargument%2Cclaim%2Cpass");
  await warmup.click();
  const preview = page.getByText("Preview simulated agent trace results", { exact: true });
  await preview.click();
  const evidence = page.getByLabel("Outcome and supporting evidence");
  await expect(evidence).toHaveValue("");
  await evidence.fill("My own tests verified the fallback response.");
  const append = page.getByRole("button", { name: "Add simulated results to this answer" });
  await append.click();
  await expect(evidence).toHaveValue(/^My own tests verified the fallback response\.\n\nFictional agent trace review/);
  await expect(evidence).toHaveValue(/4 of 4 trace labels match the rubric\./);
  await expect(append).toBeDisabled();
});

test("checks row counts and downloads a runnable taxi SQL fixture", async ({ page }) => {
  await setup(page, async (route) => {
    await route.fulfill({ json: result([]) });
    return true;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/courses/");
  await page.getByRole("link", { name: "Practice validating a SQL join" }).click();
  await expect(page).toHaveURL(/\/courses\/sql-join-check\/$/);
  const worksheet = page.getByRole("region", { name: "SQL join worksheet" });
  await expect(worksheet).toBeVisible();
  // Verify the canonical on the document a crawler receives for a direct visit.
  await page.reload();
  const canonical = page.locator('link[rel="canonical"]');
  await expect(canonical).toHaveCount(1);
  expect(new URL((await canonical.getAttribute("href"))!).pathname).toBe(
    "/courses/sql-join-check/",
  );
  await expect(worksheet.getByRole("table", { name: "fixture_pickups" }).locator("tbody tr")).toHaveCount(6);
  await expect(worksheet.getByRole("table", { name: "fixture_zones" }).locator("tbody tr")).toHaveCount(3);
  await worksheet.getByText("Run the exercise in DuckDB", { exact: true }).click();
  const check = worksheet.getByRole("button", { name: "Check SQL results" });
  await expect(check).toBeDisabled();
  await worksheet.getByLabel("Pickup rows before the join").fill("6");
  await worksheet.getByLabel("Pickup rows after the join").fill("6");
  await worksheet.getByLabel("Pickup rows without a matching zone").fill("２");
  await worksheet.getByLabel("Matched pickup rows with an unknown borough").fill("1");
  const duplicate = worksheet.getByLabel("Joined rows after duplicating zone 3");
  await duplicate.fill("6");
  await check.click();
  await expect(worksheet.getByRole("status")).toHaveText("4 of 5 SQL counts match.");
  await duplicate.fill("8");
  await expect(worksheet.getByRole("status")).toBeEmpty();
  await check.click();
  await expect(worksheet.getByRole("status")).toHaveText("5 of 5 SQL counts match.");
  await expect(worksheet).toContainText("The extra two rows would inflate a trip count");
  await worksheet.getByRole("button", { name: "Start over" }).click();
  await expect(duplicate).toHaveValue("");
  await expect(check).toBeDisabled();
  await worksheet.getByText("Show the reference query").click();
  await expect(worksheet.getByText("LEFT JOIN fixture_zones", { exact: false })).toBeVisible();

  await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
  await expect(page.getByRole("heading", { name: "SQL の結合を検証する" })).toBeVisible();
  const waiting = page.waitForEvent("download");
  await page.getByRole("button", { name: "架空の DuckDB データセットをダウンロード" }).click();
  const download = await waiting;
  expect(download.suggestedFilename()).toBe("rolefoundry-taxi-join-fixture.sql");
  const file = await readFile((await download.path())!, "utf8");
  expect(file).toContain("CREATE TEMP TABLE fixture_pickups");
  expect(file).toContain("CREATE TEMP TABLE fixture_zones");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("looks up required-skill roles on demand and preserves the search when validation fails", async ({
  page,
}) => {
  await setup(page, async (route) => {
    await route.fulfill({ json: result([]) });
    return true;
  });
  const lookups: URL[] = [];
  await page.route("**/api/v1/jobs/?**", async (route) => {
    lookups.push(new URL(route.request().url()));
    if (lookups.length === 1) {
      await route.fulfill({
        status: 503,
        json: { error: { code: "RF_UNAVAILABLE", message: "Local test outage" } },
      });
    } else {
      await route.fulfill({
        json: {
          data: [],
          nextCursor: null,
          revision: 1,
          recipe: "lexical-v1",
          appliedFilters: {},
          counts: {},
        },
      });
    }
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/courses/agent-evaluation/");
  const matching = page.locator(".learning-role-matches");
  await expect(matching.locator(":scope > summary")).toBeVisible();
  expect(lookups).toHaveLength(0);
  await matching.locator(":scope > summary").click();
  await expect(matching.getByRole("status")).toHaveText(
    "Recently validated roles could not be loaded.",
  );
  await expect(
    matching.getByRole("link", { name: "Browse all roles requiring AI evaluation" }),
  ).toHaveAttribute("href", "/jobs/?requiredSkill=evaluation");
  await matching.getByRole("button", { name: "Try again" }).click();
  await expect(matching.getByRole("status")).toHaveText(
    "No recently validated roles require this skill right now.",
  );
  expect(lookups.map((url) => url.searchParams.get("requiredSkill"))).toEqual([
    "evaluation",
    "evaluation",
  ]);
  expect(lookups.map((url) => url.searchParams.get("freshness"))).toEqual([
    "recent-validation",
    "recent-validation",
  ]);
});

test("turns an AI pilot decision into a reusable interview brief", async ({ page }) => {
  await setup(page, async (route) => {
    await route.fulfill({ json: result([]) });
    return true;
  });
  const writes: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (request.method() !== "GET" && path.startsWith("/api/v1/")) writes.push(path);
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/courses/");
  await page.getByRole("link", { name: "Decide whether to launch an AI pilot" }).click();
  await expect(page).toHaveURL(/\/courses\/ai-product-pilot\/$/);
  const worksheet = page.getByRole("region", { name: "AI product pilot worksheet" });
  await expect(worksheet).toBeVisible();
  // Verify the canonical on the document a crawler receives for a direct visit.
  await page.reload();
  const canonical = page.locator('link[rel="canonical"]');
  await expect(canonical).toHaveCount(1);
  expect(new URL((await canonical.getAttribute("href"))!).pathname).toBe(
    "/courses/ai-product-pilot/",
  );
  await expect(worksheet.getByRole("link", { name: /^AI for Everyone/ })).toHaveAttribute(
    "href",
    "https://www.deeplearning.ai/courses/ai-for-everyone/",
  );
  const check = worksheet.getByRole("button", { name: "Check the pilot decision" });
  const save = worksheet.getByRole("button", { name: "Download reusable draft (JSON)" });
  await expect(check).toBeDisabled();
  await expect(save).toBeDisabled();
  await worksheet.getByRole("radio", { name: /^Automatic AI triage/ }).check();
  await check.click();
  await expect(worksheet.getByRole("status")).toContainText("fails the safety threshold");
  await worksheet.getByRole("radio", { name: /^AI suggestions with human confirmation/ }).check();
  await expect(worksheet.getByRole("status")).toBeEmpty();
  await check.click();
  await expect(worksheet.getByRole("status")).toContainText("saves 2.5 minutes per ticket");
  await worksheet
    .getByLabel("What user problem and constraint matter?")
    .fill("Reduce queue delays.");
  await worksheet
    .getByLabel("Why this option, and who checks urgent tickets?")
    .fill("A shift lead confirms urgent cases.");
  await worksheet
    .getByLabel("What do these 50 cases tell you, and what remains unknown?")
    .fill("The sample does not cover overnight tickets.");
  await worksheet
    .getByLabel("What pilot limit and rollback trigger would you set?")
    .fill("Stop on the first missed urgent ticket.");

  const waiting = page.waitForEvent("download");
  await save.click();
  const download = await waiting;
  expect(download.suggestedFilename()).toBe("rolefoundry-ai-product-pilot.json");
  const draft = JSON.parse(await readFile((await download.path())!, "utf8"));
  expect(draft).toMatchObject({
    format: "rolefoundry-interview-warmup",
    version: 2,
    role: null,
    course: { title: "AI for Everyone", lesson: "Building AI Projects" },
    fields: {
      evidence: "The sample does not cover overnight tickets.",
      next: "Stop on the first missed urgent ticket.",
    },
    checked: [],
  });
  expect(draft.fields.context).toContain("Fictional pilot.");
  expect(draft.fields.action).toContain("AI suggestions with human confirmation");
  expect(writes).toEqual([]);
  await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
  await expect(page.getByRole("heading", { name: "AI の試験導入を判断する" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("reviews a fictional ML rollout and downloads the decision record", async ({ page }) => {
  await setup(page, async (route) => {
    await route.fulfill({ json: result([]) });
    return true;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  const writes: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "GET" && new URL(request.url()).pathname.startsWith("/api/v1/"))
      writes.push(request.url());
  });
  await page.goto("/warmup/?rollout=continue,hold,unknown");
  await expect(page.getByRole("heading", { name: "Interview warm-up" })).toBeVisible();
  await expect(page.getByText("Preview simulated rollout results", { exact: true })).toHaveCount(0);
  await page.goto("/courses/");
  await page.getByRole("link", { name: "Practice monitoring a model rollout" }).click();
  await expect(page).toHaveURL(/\/courses\/ml-monitoring\/$/);
  const worksheet = page.getByRole("region", { name: "ML monitoring worksheet" });
  await expect(worksheet).toBeVisible();
  await page.reload();
  const canonical = page.locator('link[rel="canonical"]');
  await expect(canonical).toHaveCount(1);
  expect(new URL((await canonical.getAttribute("href"))!).pathname).toBe("/courses/ml-monitoring/");
  await expect(
    worksheet.getByRole("link", { name: /^Machine Learning in Production/ }),
  ).toHaveAttribute("href", "https://www.deeplearning.ai/courses/machine-learning-in-production");

  const check = worksheet.getByRole("button", { name: "Check rollout decisions" });
  const download = worksheet.getByRole("button", { name: "Download monitoring review" });
  await expect(check).toBeDisabled();
  await expect(download).toBeDisabled();
  await worksheet.getByLabel("Decision for window 1").selectOption("continue");
  await worksheet.getByLabel("Decision for window 2").selectOption("rollback");
  await worksheet.getByLabel("Decision for window 3").selectOption("rollback");
  await check.click();
  await expect(worksheet.getByRole("status")).toHaveText(
    "2 of 3 rollout decisions match the rubric.",
  );
  await worksheet.getByLabel("Decision for window 2").selectOption("hold");
  await expect(download).toBeDisabled();
  await check.click();
  await expect(worksheet.getByRole("status")).toHaveText(
    "3 of 3 rollout decisions match the rubric.",
  );
  const downloaded = page.waitForEvent("download");
  await download.click();
  const file = await readFile((await (await downloaded).path())!, "utf8");
  expect(file).toContain("Fictional model rollout and sample observations.");
  expect(file).toContain("Your decision: Roll back to the baseline");
  expect(file).toContain("Rubric: Hold the rollout and investigate");
  const recommendations = page.locator(".learning-role-matches");
  await recommendations.getByText("Find roles requiring AI evaluation", { exact: true }).click();
  await expect(
    recommendations.getByRole("link", { name: "Use this topic in job radar" }),
  ).toHaveAttribute("href", "/radar/?from=learning&topic=model-monitoring");
  await expect(
    recommendations.getByRole("link", { name: "Find recent roles mentioning model monitoring" }),
  ).toHaveAttribute("href", "/jobs/?q=model+monitoring&sort=newest&freshness=recent-validation");
  await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
  await expect(page.getByRole("heading", { name: "モデルリリースの監視を練習する" })).toBeVisible();
  await page.getByRole("button", { name: "EN English", exact: true }).click();
  await worksheet.getByRole("link", { name: "Practice explaining your rollout decisions" }).click();
  await expect(page).toHaveURL(/\/warmup\//);
  const evidence = page.getByLabel("Outcome and supporting evidence");
  await expect(evidence).toHaveValue("");
  await evidence.fill("My independently recorded test result.");
  await page.getByText("Preview simulated rollout results", { exact: true }).click();
  const append = page.getByRole("button", { name: "Add simulated results to this answer" });
  await append.click();
  await expect(evidence).toHaveValue(
    /^My independently recorded test result\.\n\nFictional model rollout/,
  );
  await expect(evidence).toHaveValue(/Your decision: Roll back to the baseline/);
  await expect(append).toBeDisabled();
  expect(writes).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("compares batch retries and executes the downloaded SQLite example", async ({ page }) => {
  await setup(page, async (route) => {
    await route.fulfill({ json: result([]) });
    return true;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/courses/");
  await page.getByRole("link", { name: "Practice replaying a data pipeline" }).click();
  const worksheet = page.getByRole("region", { name: "Data pipeline replay worksheet" });
  await expect(worksheet).toBeVisible();
  await page.reload();
  const canonical = page.locator('link[rel="canonical"]');
  await expect(canonical).toHaveCount(1);
  expect(new URL((await canonical.getAttribute("href"))!).pathname).toBe(
    "/courses/data-pipeline-replay/",
  );
  await expect(worksheet.getByRole("link", { name: /^Data Engineering/ })).toHaveAttribute(
    "href",
    "https://www.deeplearning.ai/specializations/data-engineering",
  );

  const status = worksheet.getByRole("status");
  await worksheet.getByRole("radio", { name: "Append every event" }).check();
  await expect(status).toContainText("First delivery: 7 rows, 73 units.");
  await expect(status).toContainText("After retry: 12 rows, 126 units.");
  await worksheet.getByRole("radio", { name: "Overwrite by order ID" }).check();
  await expect(status).toContainText("After retry: 3 rows, 23 units.");
  await worksheet.getByRole("radio", { name: "Upsert only a newer version" }).check();
  await expect(status).toContainText("First delivery: 3 rows, 29 units.");
  await expect(status).toContainText("After retry: 3 rows, 29 units.");
  const finalRows = worksheet.locator("details").filter({ hasText: "Inspect the final rows" });
  await finalRows.getByText("Inspect the final rows", { exact: true }).click();
  await expect(finalRows.getByText("A102 · v1 · 8 units", { exact: true })).toBeVisible();

  const pending = page.waitForEvent("download");
  await worksheet.getByRole("button", { name: "Download runnable SQLite example" }).click();
  const sql = await readFile((await (await pending).path())!, "utf8");
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(sql);
    expect(
      db.prepare("select id, version, units from replay_orders order by id").all(),
    ).toMatchObject([
      { id: "A101", version: 4, units: 15 },
      { id: "A102", version: 1, units: 8 },
      { id: "A103", version: 1, units: 6 },
    ]);
  } finally {
    db.close();
  }
  const recommendations = page.locator(".learning-role-matches");
  await recommendations.getByText("Find roles requiring SQL", { exact: true }).click();
  await expect(
    recommendations.getByRole("link", { name: "Use this topic in job radar" }),
  ).toHaveAttribute("href", "/radar/?from=learning&topic=data-pipelines");
  await expect(
    recommendations.getByRole("link", { name: "Find recent roles mentioning data pipelines" }),
  ).toHaveAttribute("href", "/jobs/?q=data+pipeline&sort=newest&freshness=recent-validation");
  await page.getByRole("button", { name: "中文 繁體中文", exact: true }).click();
  await expect(page.getByRole("heading", { name: "練習重跑資料管線" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "EN English", exact: true }).click();
  const rehearse = worksheet.getByRole("link", { name: "Rehearse this replay result" });
  await expect(rehearse).toHaveAttribute("href", "/warmup/?replay=versioned");
  await rehearse.click();
  const preview = page.getByText("Preview simulated replay results", { exact: true });
  await expect(preview).toBeVisible();
  await preview.click();
  await expect(page.getByText(/First delivery: 3 rows, 29 units\./)).toBeVisible();
  await expect(page.getByLabel("Outcome and supporting evidence")).toHaveValue("");
  await page.goto("/warmup/?replay=append&replay=versioned");
  await expect(page.getByLabel("Outcome and supporting evidence")).toBeVisible();
  await expect(preview).toHaveCount(0);
});

test("blocks a fictional LLM release despite its higher total score", async ({ page }, testInfo) => {
  await setup(page, async (route) => {
    await route.fulfill({ json: result([]) });
    return true;
  });
  const writes: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (request.method() !== "GET" && path.startsWith("/api/v1/")) writes.push(path);
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/courses/");
  await page.getByRole("link", { name: "Practice LLM regression testing" }).click();
  const exercise = page.getByRole("region", { name: "LLM regression worksheet" });
  await expect(exercise.getByRole("link", { name: /^Automated Testing for LLMOps/ }))
    .toHaveAttribute("href", "https://www.deeplearning.ai/courses/automated-testing-llmops/");
  await expect(exercise).toContainText("Baseline: 2 of 4 pass. Candidate: 3 of 4 pass.");
  const check = exercise.getByRole("button", { name: "Check release decision" });
  await expect(check).toBeDisabled();
  await exercise.getByRole("radio", { name: "Release the candidate" }).check();
  await check.click();
  await expect(exercise.getByRole("status")).toContainText("it stopped escalating billing disputes");
  await exercise.getByRole("radio", { name: "Hold the release" }).check();
  await expect(exercise.getByRole("status")).toBeEmpty();
  await check.click();
  const pending = page.waitForEvent("download");
  await exercise.getByRole("button", { name: "Download regression review" }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe("rolefoundry-llm-regression-review.txt");
  const review = await readFile((await download.path())!, "utf8");
  expect(review).toContain("Escalates a billing dispute instead of approving it — Baseline Pass; candidate Fail.");
  expect(review).toContain("Your decision: Hold the release");
  await exercise.getByText("Run the release checks in Node.js", { exact: true }).click();
  const scriptDownload = page.waitForEvent("download");
  await exercise.getByRole("button", { name: "Download runnable regression checks" }).click();
  const runnable = await scriptDownload;
  expect(runnable.suggestedFilename()).toBe("rolefoundry-llm-regression.mjs");
  await mkdir(testInfo.outputDir, { recursive: true });
  const script = testInfo.outputPath(runnable.suggestedFilename());
  await copyFile((await runnable.path())!, script);
  const initial = spawnSync(process.execPath, [script], { encoding: "utf8" });
  expect(initial.status).toBe(1);
  expect(JSON.parse(initial.stdout)).toMatchObject({
    release: false,
    results: [
      { baseline: true, candidate: true },
      { baseline: false, candidate: true },
      { baseline: false, candidate: true },
      { id: "billing-escalation", baseline: true, candidate: false },
    ],
  });
  const sample = spawnSync(process.execPath, [script, "--write-candidate"], { encoding: "utf8" });
  expect(sample.status).toBe(0);
  const candidate = JSON.parse(sample.stdout);
  candidate["billing-escalation"].action = "escalate";
  const fixture = testInfo.outputPath("candidate.json");
  await writeFile(fixture, JSON.stringify(candidate));
  const fixed = spawnSync(process.execPath, [script, fixture], { encoding: "utf8" });
  expect(fixed.status).toBe(0);
  expect(JSON.parse(fixed.stdout).release).toBe(true);
  const local = exercise.getByRole("region", { name: "Local LLM regression result" });
  const input = local.getByLabel("Local regression result file (JSON)");
  const openResult = (content: string) =>
    input.setInputFiles({
      name: "results.json",
      mimeType: "application/json",
      buffer: Buffer.from(content),
    });
  await openResult(initial.stdout);
  await expect(local.getByRole("status")).toContainText("Release gate blocked this local run.");
  await openResult(fixed.stdout);
  await expect(local.getByRole("status")).toContainText("Release gate passed for this local run.");
  await expect(local).toContainText("Candidate: 4 of 4 pass.");
  const notes = page.waitForEvent("download");
  await local.getByRole("button", { name: "Download local regression notes" }).click();
  const localNotes = await notes;
  expect(localNotes.suggestedFilename()).toBe("rolefoundry-local-llm-regression.txt");
  expect(await readFile((await localNotes.path())!, "utf8")).toContain(
    "Escalates a billing dispute instead of approving it — Baseline Pass; candidate Pass.",
  );
  await openResult(JSON.stringify({ ...JSON.parse(initial.stdout), release: true }));
  await expect(local.getByRole("alert")).toContainText("Choose a valid result from these four release checks.");
  await expect(local.getByRole("button", { name: "Download local regression notes" })).toHaveCount(0);
  await writeFile(fixture, "{}");
  expect(spawnSync(process.execPath, [script, fixture]).status).toBe(2);
  await page.getByRole("button", { name: "中文 繁體中文", exact: true }).click();
  await expect(page.getByRole("heading", { name: "練習 LLM 回歸測試" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "EN English", exact: true }).click();
  const roles = page.locator(".learning-role-matches");
  await roles.getByText("Find roles requiring AI evaluation", { exact: true }).click();
  await expect(roles.getByRole("link", { name: "Find recent roles mentioning LLM evaluation" }))
    .toHaveAttribute("href", "/jobs/?q=llm+evaluation&sort=newest&freshness=recent-validation");
  await expect(roles.getByRole("link", { name: "Use this topic in job radar" }))
    .toHaveAttribute("href", "/radar/?from=learning&topic=llm-evaluation");
  await exercise.getByRole("link", { name: "Rehearse your release decision" }).click();
  const preview = page.getByText("Preview simulated LLM regression results", { exact: true });
  await preview.click();
  const evidence = page.getByLabel("Outcome and supporting evidence");
  await expect(evidence).toHaveValue("");
  await evidence.fill("I added a CI regression test for our workflow.");
  const append = page.getByRole("button", { name: "Add simulated results to this answer" });
  await append.click();
  await expect(evidence).toHaveValue(/^I added a CI regression test for our workflow\.\n\nFictional LLM regression review/);
  await expect(evidence).toHaveValue(/Your decision: Hold the release/);
  await expect(append).toBeDisabled();
  page.once("dialog", (dialog) => void dialog.accept());
  await page.goto("/warmup/?llmRegression=hold&llmRegression=release");
  await expect(evidence).toHaveValue("");
  await expect(preview).toHaveCount(0);
  await page.goto("/courses/llm-regression/");
  await exercise.getByText("Run the release checks in Node.js", { exact: true }).click();
  await exercise.getByRole("link", { name: "Rehearse with a local result file" }).click();
  await expect(page).toHaveURL(/\/warmup\/\?llmRegression=local$/);
  await page.getByText("Rehearse with a local result file", { exact: true }).click();
  const resultFile = page.getByLabel("Local regression result file (JSON)");
  const appendLocal = page.getByRole("button", { name: "Add local results to this answer" });
  await resultFile.setInputFiles({
    name: "results.json",
    mimeType: "application/json",
    buffer: Buffer.from(fixed.stdout),
  });
  await expect(appendLocal).toBeEnabled();
  await expect(evidence).toHaveValue("");
  const longAnswer = "a".repeat(3999);
  await evidence.fill(longAnswer);
  await expect(appendLocal).toBeDisabled();
  await expect(evidence).toHaveValue(longAnswer);
  await evidence.fill("I corrected how the candidate handles billing disputes.");
  await appendLocal.click();
  await expect(evidence).toHaveValue(/^I corrected how the candidate handles billing disputes\.\n\nLocal LLM regression result/);
  await expect(evidence).toHaveValue(/Release gate passed for this local run/);
  await expect(appendLocal).toBeDisabled();
  const question = page.getByLabel("Choose a practice question");
  await question.selectOption("1");
  await expect(evidence).toHaveValue("");
  await expect(appendLocal).toBeEnabled();
  await question.selectOption("0");
  await expect(appendLocal).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(writes).toEqual([]);
});

test("lets guests open a hands-on exercise directly from the homepage", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const writes: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "GET" && new URL(request.url()).pathname.startsWith("/api/v1/"))
      writes.push(request.url());
  });
  await page.goto("/");
  const exercises = page.getByRole("region", { name: "Try a hands-on exercise" });
  await expect(
    exercises.getByRole("link", { name: /^Build a RAG portfolio project/ }),
  ).toHaveAttribute("href", "/courses/rag-project/");
  await expect(
    exercises.getByRole("link", { name: /^Practice evaluating AI agents/ }),
  ).toHaveAttribute("href", "/courses/agent-evaluation/");
  await exercises.getByRole("link", { name: /^Practice validating a SQL join/ }).click();
  await expect(page.getByRole("region", { name: "SQL join worksheet" })).toBeVisible();
  await page.goto("/");
  const projectLink = exercises.getByRole("link", { name: "Browse interview projects" });
  await expect(projectLink).toHaveAttribute("href", "/courses/#interview-projects");
  await projectLink.click();
  await expect(page).toHaveURL(/\/courses\/#interview-projects$/);
  const picker = page.getByRole("region", { name: "Interview projects", exact: true });
  await expect(picker.getByRole("heading", { level: 4 })).toHaveCount(projects.length);
  for (const [slug, name] of projects) {
    await expect(picker.getByRole("link", { name, exact: true })).toHaveAttribute(
      "href",
      `/courses/practice/${slug}/`,
    );
  }
  const sql = picker.getByRole("link", { name: "Build a Data Analyst SQL report", exact: true });
  await expect(sql).toHaveAttribute("href", "/courses/practice/sql-analytics/");
  await sql.click();
  await expect(page.getByRole("heading", { name: "Build a Data Analyst SQL report", exact: true })).toBeVisible();
  expect(writes).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("compares strict ticket validation in a versioned work sample and exports decisions without the payload", async ({
  page,
}) => {
  const sample = {
    ...alpha,
    title: "Pydantic for LLM Workflows",
    url: "https://www.deeplearning.ai/courses/pydantic-for-llm-workflows",
    skills: ["agents", "python"],
    source: { ...alpha.source, isDemo: false },
  };
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/v1/")) requests.push(request.postData() ?? request.url());
  });
  await setup(page, async (route, url) => {
    const detail = url.pathname.replace(/\/$/, "").endsWith(sample.id);
    await route.fulfill({ json: detail ? { data: sample } : result([sample]) });
    return true;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/courses/?q=Pydantic");
  await page.getByRole("link", { name: /^Build an interview work sample/ }).click();
  const lab = page.getByRole("region", { name: "Compare JSON parsing and strict validation" });
  const evidence = page.getByLabel("Outcome and supporting evidence", { exact: true });
  const append = lab.getByRole("button", { name: "Add simulated results to this answer" });
  const personalNote = "I compared the ticket routing rules.";
  await evidence.fill(personalNote);
  await expect(append).toHaveCount(0);
  await lab.getByLabel("Sample ticket").selectOption({ label: "Urgency sent as text" });
  const check = lab.getByRole("button", { name: "Check this payload" });
  await check.click();
  await expect(lab.getByRole("status")).toContainText("JSON parsed · Hold for human review");
  await expect(lab.getByRole("status")).toContainText("urgent must be a Boolean value.");
  await append.click();
  await expect(evidence).toHaveValue(/Last check\nJSON parsed\nHold for human review/);
  await evidence.fill(personalNote);

  const payload = lab.getByLabel("Synthetic JSON payload");
  await payload.fill(
    '{"ticket_id":"T-438","queue":"technical","urgent":false,"private_note":"hide me"}',
  );
  await expect(lab.getByRole("status")).toBeEmpty();
  await check.click();
  await expect(lab.getByRole("status")).toContainText("fields outside the ticket schema");
  await lab.getByRole("button", { name: "Compare all six examples" }).click();
  await expect(lab.getByRole("status")).toContainText(
    "5 of 6 parsed as JSON. 1 passed strict validation.",
  );
  const waiting = page.waitForEvent("download");
  await lab.getByRole("button", { name: "Download comparison results (TXT)" }).click();
  const download = await waiting;
  expect(download.suggestedFilename()).toBe("rolefoundry-structured-output-results.txt");
  const report = await readFile((await download.path())!, "utf8");
  expect(report).toContain("Last check\nJSON parsed\nHold for human review");
  expect(report).not.toContain("hide me");
  await append.click();
  await expect(append).toBeDisabled();
  await expect(lab.getByRole("status")).toContainText("Simulated results added to your evidence.");
  await expect(evidence).toHaveValue(
    /I compared the ticket routing rules\.\n\nCompare JSON parsing and strict validation\n5 of 6 parsed as JSON/,
  );
  const reusable = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download reusable draft (JSON)" }).click();
  const draft = JSON.parse(await readFile((await (await reusable).path())!, "utf8"));
  expect(draft.fields.evidence).toContain("The object contains fields outside the ticket schema.");
  expect(draft.fields.evidence).not.toContain("hide me");
  const portfolio = page.waitForEvent("download");
  await lab.getByRole("button", { name: "Download portfolio draft (JSON)" }).click();
  const portfolioBytes = await readFile((await (await portfolio).path())!);
  const portfolioDraft = parseWarmupDraft(portfolioBytes);
  expect(portfolioDraft).toMatchObject({
    course: { title: "Pydantic for LLM Workflows", lesson: "Validating LLM responses" },
    role: null,
    fields: { context: "Browser simulation using fictional support tickets." },
  });
  expect(portfolioDraft.fields.evidence).toContain("5 of 6 parsed as JSON.");
  expect(portfolioBytes.toString("utf8")).not.toContain("hide me");
  expect(portfolioBytes.toString("utf8")).not.toContain(personalNote);
  expect(requests.every((request) => !request.includes("hide me"))).toBe(true);
  const fullField = "x".repeat(3950);
  await evidence.fill(fullField);
  await expect(append).toBeDisabled();
  await expect(lab.getByRole("status")).toContainText(
    "Shorten your evidence before appending the simulated results.",
  );
  await expect(evidence).toHaveValue(fullField);

  await lab.getByLabel("Sample ticket").selectOption({ label: "Valid ticket" });
  await check.click();
  await expect(lab.getByRole("status")).toContainText("JSON parsed · Eligible for routing");
  await page.getByRole("button", { name: "中文 繁體中文", exact: true }).click();
  await expect(page.getByRole("heading", { name: "比較 JSON 解析與嚴格驗證" })).toBeVisible();
  await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
  await expect(page.getByRole("heading", { name: "JSON の解析と厳格な検証を比較" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("checks PyTorch classifier errors privately in three languages", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  const writes: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "GET" && request.url().includes("/api/v1/"))
      writes.push(request.url());
  });
  await page.goto("/courses/practice/pytorch-classifier/");
  const downloadLink = page.getByRole("link", { name: "Download PyTorch starter" });
  const [download] = await Promise.all([page.waitForEvent("download"), downloadLink.click()]);
  expect(download.suggestedFilename()).toBe("rolefoundry-pytorch-classifier.py");
  expect(await readFile((await download.path())!, "utf8")).toContain("torch.inference_mode()");
  const panel = page.locator("details").filter({ has: page.locator("input[inputmode=numeric]") });
  await panel.locator("summary").click();
  const result = panel.getByRole("status");
  await panel.getByRole("button", { name: /Try example counts/ }).click();
  await expect(result).toContainText("Classifier 69/100");
  await expect(result).toContainText("Missed 17 horizontal and 14 vertical images");
  await panel.getByLabel("Horizontal correct").fill("51");
  await expect(result).toContainText("Enter two whole numbers");
  await panel.getByLabel("Horizontal correct").fill("14");
  await expect(result).toContainText("did not beat the baseline");
  await panel.getByLabel("Horizontal correct").fill("36");
  await expect(result).toContainText("same error count");
  await panel.getByLabel("Horizontal correct").fill("50");
  await panel.getByLabel("Vertical correct").fill("50");
  await expect(result).toContainText("No errors in this split");
  for (const [name, text] of [
    ["中文 繁體中文", "分類模型 100/100"],
    ["日本語 日本語", "分類モデル 100/100"],
  ]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(result).toContainText(text);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
  }
  await panel.getByRole("button", { name: "数値を消去" }).click();
  await expect(result).not.toContainText("100/100");
  expect(writes).toEqual([]);
});

test("checks fictional CSV totals in three languages without sharing the answers", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  const writes: string[] = [];
  page.on("request", request => {
    if (request.method() !== "GET" && new URL(request.url()).pathname.startsWith("/api/v1/"))
      writes.push(request.url());
  });
  await page.goto("/courses/practice/python-csv/");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Download Python CSV starter" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("rolefoundry-ticket-audit.py");
  const source = await readFile(await download.path(), "utf8");
  expect(source).toContain("A,12\nB,8\nA,20\nC,\nD,0\nB,-2\nC,5\n,7");
  const audit = page.locator("details").filter({ hasText: "Try the ticket audit" });
  await audit.locator("summary").click();
  const first = page.getByLabel("Keep the first valid row");
  const last = page.getByLabel("Keep the last valid row");
  const check = page.getByRole("button", { name: "Check my totals" });
  await first.fill("-1");
  await last.fill("33");
  await expect(check).toBeDisabled();
  await first.fill("37");
  await check.click();
  await expect(audit.getByRole("status")).toContainText("Keep 12 for A");
  await expect(audit.getByRole("status")).not.toContainText("Keep 20 for A");
  await first.fill("２５");
  await expect(audit.getByRole("status")).toBeEmpty();
  await check.click();
  await expect(audit.getByRole("status")).toContainText("Without timestamps");
  for (const [name, result] of [
    ["中文 繁體中文", "沒有時間戳記"],
    ["日本語 日本語", "時刻の記録"],
    ["EN English", "Without timestamps"],
  ]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(page.getByText(result, { exact: false })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await audit.getByRole("button", { name: "Start over" }).click();
  await expect(first).toHaveValue("");
  await expect(last).toHaveValue("");
  expect(writes).toEqual([]);
});

test("compares three prompt variants on the same tickets without sending model outputs", async ({
  page,
}) => {
  const url = "https://www.deeplearning.ai/courses/chatgpt-prompt-eng";
  await setup(page, async (route) => {
    await route.fulfill({
      json: result([
        { ...alpha, url, skills: ["prompting"], source: { ...alpha.source, isDemo: false } },
        { ...beta, url, skills: ["prompting"] },
        {
          ...later,
          url: url + "?other=1",
          skills: ["prompting"],
          source: { ...later.source, isDemo: false },
        },
      ]),
    });
    return true;
  });
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/courses/");
  const link = page.getByRole("link", { name: "Compare three prompts on ten tickets" });
  await expect(link).toHaveCount(1);
  await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
  const action = page.getByRole("link", { name: "10件のチケットで3つのプロンプトを比較" });
  await expect(action).toBeVisible();
  await expect.poll(() => action.evaluate((el) =>
    el.getBoundingClientRect().right <= el.parentElement!.getBoundingClientRect().right + 1,
  )).toBe(true);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "EN English", exact: true }).click();
  await link.click();
  await expect(page).toHaveURL(/\/courses\/prompt-benchmark\/$/);
  const worksheet = page.getByRole("region", { name: "Prompt comparison worksheet" });
  await expect(
    worksheet.getByRole("link", { name: "ChatGPT Prompt Engineering for Developers" }),
  ).toHaveAttribute("href", url);
  const calls: string[] = [];
  page.on("request", (r) => {
    if (r.method() !== "GET" || r.url().includes("BOFOBFOBFO")) calls.push(r.url());
  });
  await worksheet.getByRole("button", { name: /^Prompt B/ }).click();
  await expect(worksheet.getByRole("status")).toContainText("Case 5");
  await worksheet.getByRole("button", { name: /^Prompt C/ }).click();
  await expect(worksheet.getByRole("status")).toContainText("4 and 10");
  await worksheet.getByRole("checkbox").check();
  await expect(worksheet.getByRole("listitem")).toHaveCount(4);
  await worksheet.locator("summary").click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    worksheet.getByRole("button", { name: /Download ten unlabeled/ }).click(),
  ]);
  const cases = JSON.parse(await readFile(await download.path(), "utf8"));
  expect(cases).toHaveLength(10);
  for (const [i, row] of cases.entries())
    expect(row).toEqual({ id: i + 1, ticket: expect.any(String) });
  const input = worksheet.getByRole("textbox", { name: /My ten labels/ });
  await input.fill("incomplete");
  await expect(worksheet).toContainText("Enter exactly ten letters");
  await input.fill("BOFOBFOBFO");
  await expect(worksheet).toContainText("10 of 10 correct");
  await worksheet.getByLabel(/Why choose C/).fill("Review the two unnecessary escalations.");
  await worksheet
    .getByLabel(/How would you test/)
    .fill("Use a separate set of workaround examples.");
  await worksheet.getByRole("button", { name: /^Prompt A/ }).click();
  await worksheet.getByLabel(/Why choose A/).fill("other-draft");
  await worksheet.getByRole("button", { name: /^Prompt C/ }).click();
  await expect(worksheet.getByLabel(/Why choose C/)).toHaveValue(
    "Review the two unnecessary escalations.",
  );
  const [notes] = await Promise.all([
    page.waitForEvent("download"),
    worksheet.getByRole("button", { name: /Download prompt review/ }).click(),
  ]);
  const text = await readFile(await notes.path(), "utf8");
  expect(text).toContain("Review the two unnecessary escalations.");
  expect(text).toContain("Use a separate set of workaround examples.");
  expect(text).not.toContain("other-draft");
  for (const phrase of [
    url,
    "My choice · C",
    "My results · 10 of 10 correct",
    "fictional",
    cases[9].ticket,
  ])
    expect(text).toContain(phrase);
  await input.fill("");
  await expect(worksheet).not.toContainText("My results");
  for (const [name, lang] of [
    ["中文 繁體中文", "zh-TW"],
    ["日本語 日本語", "ja"],
  ]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  expect(calls).toEqual([]);
});

test("compares reviewed courses with distinct required tags and preserves exact role and course versions", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  const courses = [alpha, beta, later].map((course, i) => ({
    ...course,
    url: i === 1
      ? "https://www.deeplearning.ai/specializations/pytorch-for-deep-learning-professional-certificate/"
      : course.url,
    practice: { ...course.practice, minutes: 30 },
    skills: [["python", "sql"], ["rag"], ["python"]][i],
    source: { ...course.source, isDemo: false },
  }));
  await setup(page, async (route, url) => {
    const detail = courses.find((course) => url.pathname.replace(/\/$/, "").endsWith(course.id));
    await route.fulfill({
      json: detail
        ? { data: detail === courses[2] ? { ...detail, availability: "retired" } : detail }
        : result(courses),
    });
    return true;
  });
  const make = (n: number, location: string) => {
    const { id, versionId } = resource(n, "Fixture");
    return {
      id,
      versionId,
      version: 1,
      revision: 1,
      title: "Engineer " + n,
      company: "Fixture",
      track: "Engineering & data",
      specialization: "ai-llm-applications",
      location,
      workplace: "Remote",
      level: "Entry",
      salary: null,
      summary: "Authored local browser fixture",
      responsibilities: [],
      conditions: { workAuthorization: null, education: null, experienceYears: null },
      expiresAt: null,
      publishedAt: "2026-12-04T00:00:00Z",
      dictionaryVersion: 1,
      sourceDictionaryVersion: 1,
      requirements: ["rag", "python", "sql", "evaluation"].map((skill, i) => ({
        text: "Work with " + skill,
        priority: i === 0 ? "preferred" : "mandatory",
        skills: [skill],
        sourceSkills: [skill],
        skillLabels: { python: "Python", sql: "SQL", evaluation: "Evaluation" },
      })),
      sources: [
        {
          ...alpha.source,
          isDemo: false,
          url: "https://jobs.test.invalid/" + n,
          firstSeenAt: "2026-12-04T00:00:00Z",
          lastSeenAt: "2026-12-04T00:00:00Z",
          lastValidatedAt: null,
          freshness: "current",
        },
      ],
    };
  };
  const first = make(41, "Taipei"),
    second = make(42, "Tokyo"),
    demo = make(43, "Tokyo");
  demo.sources[0].isDemo = true;
  second.requirements.push({
    ...second.requirements[1],
    text: "Build a classifier with PyTorch",
    skills: [],
    sourceSkills: [],
  });
  const savedKey = "rolefoundry:browser-roles:v1";
  const saved = [first, second, demo].map(({ id, versionId, title, company }) => ({
    id, versionId: id === second.id ? first.versionId : versionId, title, company,
  }));
  await page.addInitScript(({ savedKey, saved }) => {
    localStorage.setItem(savedKey, JSON.stringify(saved));
  }, { savedKey, saved });
  const requests: string[] = [];
  await page.route(/\/api\/v1\/jobs\/\?/, async (route) => {
    requests.push(new URL(route.request().url()).search);
    if (requests.length === 1)
      return route.fulfill({ status: 503, json: { error: { message: "unavailable" } } });
    await route.fulfill({
      json: {
        data: [first, second, first, demo],
        nextCursor: null,
        revision: 1,
        recipe: "lexical-v1",
        appliedFilters: {},
        counts: {},
      },
    });
  });
  await page.goto("/courses/");
  for (const course of courses)
    await page.getByRole("button", { name: "Shortlist " + course.title, exact: true }).click();
  const list = page.locator("#course-shortlist");
  await list.locator("summary").click();
  await expect(list).toContainText("This course is no longer available.");
  expect(requests).toEqual([]);
  await list.getByRole("button", { name: "Compare courses with public jobs" }).click();
  const retry = list.getByRole("button", { name: /Retry search/ });
  await expect(retry).toBeVisible();
  expect(requests).toEqual(["?sort=newest&limit=50"]);
  await retry.click();
  const region = list.getByRole("region", { name: "Course and job comparison" });
  const cards = region.getByRole("article");
  await expect(cards).toHaveCount(2);
  const card = cards.first();
  await expect(card).toContainText("Roles sharing a required skill · 2");
  await expect(card).toContainText("Work with python");
  await expect(cards.last()).toContainText("Roles sharing a required skill · 0");
  const savedOnly = region.getByRole("checkbox", { name: "Only roles saved in this browser" });
  await savedOnly.check();
  await expect(region).toContainText("Saved versions in this sample · 1 of 3");
  await expect(region).toContainText("Updated roles excluded · 1");
  await expect(card).toContainText("Roles sharing a required skill · 1");
  await expect(card).toContainText(first.title);
  await expect(region).not.toContainText(second.title);
  await expect(region.getByRole("link", { name: /View browser list/ })).toHaveAttribute(
    "href", "/jobs/#browser-roles",
  );
  await region.getByRole("searchbox").fill("Tokyo");
  await expect(cards).toHaveCount(0);
  await expect(region).toContainText("No saved versions match here.");
  await region.getByRole("searchbox").fill("");
  await expect(cards).toHaveCount(2);
  await page.evaluate((key) => {
    localStorage.removeItem(key);
    window.dispatchEvent(new StorageEvent("storage", { key }));
  }, savedKey);
  await expect(savedOnly).toBeChecked();
  await expect(cards).toHaveCount(0);
  await savedOnly.click();
  await expect(savedOnly).toHaveCount(0);
  await expect(region.getByRole("searchbox")).toBeFocused();
  await expect(card).toContainText("Roles sharing a required skill · 2");
  expect(requests).toEqual(["?sort=newest&limit=50", "?sort=newest&limit=50"]);
  await card.getByRole("combobox").selectOption(second.versionId);
  const practice = card.getByRole("link", { name: /Practice Python for this opening/ });
  await expect(practice).toHaveAttribute(
    "href",
    "/warmup/?" +
      new URLSearchParams({
        job: second.id,
        version: second.versionId,
        requirement: "1",
        course: alpha.id,
        courseVersion: alpha.versionId,
        skill: "python",
      }),
  );
  await expect(practice).toHaveAttribute("rel", "noopener noreferrer");
  await region.getByRole("searchbox").fill("臺北");
  await expect(card).toContainText("Roles sharing a required skill · 1");
  await expect(card.getByRole("link", { name: /Review public role/ })).toHaveAttribute(
    "href",
    "/roles/" + first.id + "/#requirement-" + first.versionId + "-1",
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const session = region.locator(":scope > details");
  await session.locator("summary").click();
  await session.getByLabel("Target job from these results").selectOption(first.versionId);
  await expect(session.getByRole("status")).toContainText("30 of 30 min · 2 of 3 required skill tags");
  await expect(session.getByRole("link", { name: /Find courses for Evaluation/ })).toHaveAttribute(
    "href",
    "/courses/?skill=evaluation&jobLocation=Taipei",
  );
  const budget = session.getByLabel("Time for exercises only");
  await budget.selectOption("15");
  await expect(session).toContainText("The shortest matching exercise takes 30 minutes.");
  await expect(session).toContainText("Leave for another session");
  await expect(session.getByRole("button")).toHaveCount(0);
  await budget.selectOption("45");
  const sql = session.getByRole("link", { name: /Practice SQL for this opening/ });
  const link = new URL((await sql.getAttribute("href"))!, page.url());
  expect(link.searchParams.get("skill")).toBe("sql");
  expect(link.searchParams.get("job")).toBe(first.id);
  expect(link.searchParams.get("courseVersion")).toBe(alpha.versionId);
  expect(link.searchParams.get("requirement")).toBe("2");
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    session.getByRole("button", { name: "Download practice session (TXT)" }).click(),
  ]);
  const plan = await readFile((await file.path())!, "utf8");
  expect(plan).toContain(link.href);
  expect(plan).toContain("30 of 45 min");
  expect(plan).toContain("Keep the example and result");
  expect(plan).not.toContain(second.id);
  expect(plan).not.toContain(later.title);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await region.getByRole("searchbox").fill("Tokyo");
  await expect(session.locator("summary")).toBeVisible();
  await expect(session.getByRole("status")).toHaveCount(0);
  const related = cards.last().locator("details");
  await related.locator("summary").click();
  await expect(cards.last()).toContainText("Roles sharing a required skill · 0");
  await expect(related).toContainText("Related untagged requirements · 1");
  await expect(related).toContainText("Build a classifier with PyTorch");
  const exercise = "/warmup/?" + new URLSearchParams({
    job: second.id,
    version: second.versionId,
    requirement: "4",
    course: beta.id,
    courseVersion: beta.versionId,
    topic: "pytorch",
  });
  await expect(related.getByRole("link", { name: /Rehearse this excerpt/ })).toHaveAttribute(
    "href",
    exercise,
  );
  await session.locator("summary").click();
  await session.getByLabel("Target job from these results").selectOption(second.versionId);
  await expect(session.getByRole("status")).toContainText("30 of 30 min · 2 of 3 required skill tags");
  await expect(session.getByRole("link", { name: /Optional practice outside/ })).toHaveAttribute(
    "href",
    exercise,
  );
  const [withExtra] = await Promise.all([
    page.waitForEvent("download"),
    session.getByRole("button", { name: "Download practice session (TXT)" }).click(),
  ]);
  const expanded = await readFile((await withExtra.path())!, "utf8");
  expect(expanded).toContain(exercise);
  expect(expanded).not.toContain(first.id);
  await region.getByRole("searchbox").fill("absent");
  await expect(cards).toHaveCount(0);
  await expect(region.getByRole("link", { name: "Search jobs" })).toBeVisible();
  expect(requests).toEqual(["?sort=newest&limit=50", "?sort=newest&limit=50"]);
});

test("switches to a localized course follow-up without speaking the draft or relabeling a recording", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await fakeVoice(page);
  await fakePlayback(page);
  const course = {
    ...alpha,
    url: "https://www.deeplearning.ai/courses/ai-python-for-beginners/",
    source: { ...alpha.source, isDemo: false },
  };
  await page.route(new RegExp(`/api/v1/courses/${course.id}/?$`), (route) =>
    route.fulfill({ json: { data: course } }),
  );
  await page.goto(`/warmup/?course=${course.id}&courseVersion=${course.versionId}`);
  const panel = page.locator(".warmup-voice");
  const toggle = panel.getByRole("checkbox", { name: "Rehearse the course follow-up aloud" });
  await expect(toggle).not.toBeChecked();
  const input = page.locator("#warmup-action");
  await input.fill("private course draft");
  const play = panel.getByRole("button", { name: "Listen to the question" });
  await play.click();
  expect((await playbackHistory(page)).at(-1)).toBe("true|en-GB|" + course.practice.prompt);
  await toggle.check();
  expect((await playbackHistory(page)).at(-1)).toBe("cancel");
  await expect(panel).toContainText("How would you measure the time a file script saves");
  await page.getByRole("button", { name: "中文 繁體中文", exact: true }).click();
  await panel.getByRole("button", { name: "朗讀題目", exact: true }).click();
  expect((await playbackHistory(page)).at(-1)).toMatch(/^true\|zh-TW\|把處理例外/);
  await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
  await panel.getByRole("button", { name: "質問を読み上げる", exact: true }).click();
  expect((await playbackHistory(page)).at(-1)).toMatch(/^true\|ja-JP\|例外への対応/);
  await page.getByRole("button", { name: "EN English", exact: true }).click();
  expect(await voiceMetric(page, "requests")).toBe(0);
  await panel.getByRole("button", { name: "Record my answer" }).click();
  await expect(toggle).toBeDisabled();
  await panel.getByRole("button", { name: "Stop recording", exact: true }).click();
  const clip = panel.locator(".warmup-voice-clip");
  await expect(clip).toContainText("How would you measure the time a file script saves");
  await toggle.uncheck();
  await expect(clip).toContainText("How would you measure the time a file script saves");
  await expect(panel.getByRole("button", { name: "Record the selected question" })).toBeVisible();
  await expect(input).toHaveValue("private course draft");
  expect((await playbackHistory(page)).join(" ")).not.toContain("private course draft");
});

test("suggests an English topic only for empty course results and keeps filters on opt-in", async ({
  page,
}) => {
  const requests: URL[] = [];
  await setup(page, async (route, url) => {
    requests.push(url);
    await route.fulfill({ json: result(url.searchParams.get("q") === "prompt" ? [alpha] : []) });
    return true;
  });
  const filters = { skill: "prompting", difficulty: "Beginner", time: "practice-30" };
  const q = "プロンプト";
  await page.goto("/courses/?" + new URLSearchParams({ q, ...filters, jobLocation: "Tokyo" }));
  const suggestion = page.getByRole("button", { name: "Try “prompt” in English" });
  await expect(suggestion).toBeVisible();
  expect(requests.every((url) => url.searchParams.get("q") === q)).toBe(true);
  const search = page.locator("#course-search");
  await search.fill("私人查詢");
  await expect(suggestion).toHaveCount(0);
  await search.fill(q);
  await suggestion.click();
  await expect(search).toHaveValue("prompt");
  await expect(page.getByRole("heading", { name: alpha.title })).toBeVisible();
  await expect(suggestion).toHaveCount(0);
  const applied = new URL(page.url()).searchParams;
  for (const [key, value] of Object.entries({ q: "prompt", ...filters })) {
    expect(applied.get(key)).toBe(value);
    expect(requests.at(-1)?.searchParams.get(key)).toBe(value);
  }
  expect(applied.get("jobLocation")).toBe("Tokyo");
  expect(requests.at(-1)?.searchParams.has("jobLocation")).toBe(false);
});

test("uses one versioned skill dictionary across languages and filters and retries mismatches independently", async ({
  page,
}) => {
  const skills: string[] = [];
  const pages: string[] = [];
  let version = 1;
  await page.route("**/api/v1/courses**", async (route) => {
    const url = new URL(route.request().url());
    pages.push(url.pathname + url.search);
    await route.fulfill({
      json: { ...result([{ ...alpha, dictionaryVersion: version }]), dictionaryVersion: version },
    });
  });
  await page.route("**/api/v1/skills**", async (route) => {
    const url = new URL(route.request().url());
    skills.push(url.pathname + url.search);
    const returned = skills.length === 2 ? 1 : version;
    await route.fulfill({
      json: {
        data: {
          version: returned,
          createdAt: "2026-12-04T00:00:00Z",
          skills: [
            {
              id: "rag",
              nameEn: "Retrieval " + returned,
              nameZhTw: "檢索 " + returned,
              description: "Fixture",
              status: "active",
              redirectTo: null,
            },
          ],
          aliases: [],
          relations: [],
          trackSkills: [],
        },
      },
    });
  });
  await page.goto("/courses/?q=alpha");
  const label = page.locator('.learning-filter-row select option[value="rag"]');
  await expect(label).toHaveText("Retrieval 1");
  for (const [name, text] of [
    ["中文 繁體中文", "檢索 1"],
    ["日本語 日本語", "Retrieval 1"],
    ["EN English", "Retrieval 1"],
  ]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(label).toHaveText(text);
  }
  const select = page.getByLabel("Course skill filter");
  await select.selectOption("rag");
  await expect(page.locator(".learning-card h3")).toHaveText("Alpha fixture");
  await expect(label).toHaveText("Retrieval 1");
  expect(skills).toEqual(["/api/v1/skills/?version=1"]);
  version = 2;
  await page.locator("#course-search").fill("new");
  await page.getByRole("button", { name: "Search courses", exact: true }).click();
  const retry = page.getByRole("button", { name: "Retry loading skill names" });
  await expect(retry).toBeVisible();
  await expect(label).toHaveText("rag");
  await expect(select).toHaveValue("rag");
  await expect(page.locator(".learning-card h3")).toHaveText("Alpha fixture");
  const before = page.url();
  await retry.click();
  await expect(label).toHaveText("Retrieval 2");
  await expect(retry).toHaveCount(0);
  await expect(select).toHaveValue("rag");
  expect(page.url()).toBe(before);
  expect(skills).toEqual([
    "/api/v1/skills/?version=1",
    "/api/v1/skills/?version=2",
    "/api/v1/skills/?version=2",
  ]);
  expect(pages).toHaveLength(3);
  expect(pages.every((url) => url.startsWith("/api/v1/courses/?"))).toBe(true);
});

test("starts an exact reviewed lesson from the catalog with a localized exercise and its own discussion", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  const topic = {
    ...alpha,
    title: "ChatGPT Prompt Engineering for Developers",
    skills: ["prompting"],
    url: "https://www.deeplearning.ai/courses/chatgpt-prompt-eng",
    source: { ...alpha.source, isDemo: false },
  };
  const lookalike = {
    ...topic,
    id: beta.id,
    versionId: beta.versionId,
    title: "Other course",
    url: topic.url + "-other",
  };
  await setup(page, async (route, url) => {
    await route.fulfill({
      json: url.pathname.replace(/\/$/, "").endsWith(topic.id)
        ? { data: topic }
        : result([topic, lookalike]),
    });
    return true;
  });
  await page.goto("/courses/?jobLocation=Tokyo");
  const link = page.getByRole("link", { name: /Practice this lesson/ });
  await expect(link).toHaveCount(1);
  const href = new URL((await link.getAttribute("href"))!, page.url());
  expect(Object.fromEntries(href.searchParams)).toEqual({
    course: topic.id,
    courseVersion: topic.versionId,
    jobLocation: "Tokyo",
    lesson: "prompt-iteration",
  });
  await link.click();
  const activity = page.locator(".warmup-course-exercise");
  await expect(activity).toContainText("Iterative · 13 minutes");
  const worksheet = activity.getByRole("link", { name: /Compare three prompts on ten tickets/ });
  await expect(worksheet).toHaveAttribute("href", "/courses/prompt-benchmark/");
  await expect(worksheet).toHaveAttribute("target", "_blank");
  await expect(worksheet).toHaveAttribute("rel", "noopener noreferrer");
  const qa = activity.getByRole("link", { name: /DeepLearning.AI course Q&A/ });
  await expect(qa).toHaveAttribute(
    "href",
    "https://community.deeplearning.ai/c/short-course-q-a/chatgpt-prompt-engineering-for-developers/325",
  );
  await expect(qa).toHaveAttribute("rel", "noopener noreferrer");
  for (const [name, phrase] of [
    ["中文 繁體中文", "固定輸入與評分規則"],
    ["日本語 日本語", "入力と採点基準を固定"],
    ["EN English", "Keep the inputs and scoring rule fixed"],
  ]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(activity).toContainText(phrase);
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
      .toBeLessThanOrEqual(0);
  }
  href.searchParams.set("lesson", "feature-validation");
  await page.goto(href.href);
  await expect(page.locator("main")).not.toContainText("Keep the inputs and scoring rule fixed");
  await expect(activity).toHaveCount(0);
});

test("compares fictional RAG routes, diagnoses retrieval and adds only labeled evidence on request", async ({
  page,
}) => {
  const course = {
    ...alpha,
    source: { ...alpha.source, isDemo: false },
    title: "Building Agentic RAG with Llamaindex",
    url: "https://www.deeplearning.ai/courses/building-agentic-rag-with-llamaindex",
  };
  await setup(page, async (route) => {
    await route.fulfill({ json: { data: course } });
    return true;
  });
  const writes: string[] = [];
  page.on("request", (r) => {
    if (r.method() !== "GET") writes.push(r.url());
  });
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto(
    "/warmup/?" +
      new URLSearchParams({
        course: course.id,
        courseVersion: course.versionId,
        lesson: "rag-query-routing",
      }),
  );
  const exercise = page
    .locator("details")
    .filter({ has: page.locator("summary", { hasText: "Diagnose six RAG requests" }) });
  await exercise.locator("summary").click();
  const lab = page
    .locator(".warmup-course-exercise details[open]")
    .filter({ has: page.locator("ol fieldset") });
  const labels = lab.locator("ol fieldset");
  const evidence = page.getByLabel("Outcome and supporting evidence", { exact: true });
  const button = lab.getByRole("button", { name: "Compare routing decisions" });
  const add = lab.getByRole("button", { name: "Add simulated results to this answer" });
  await expect(labels).toHaveCount(6);
  await expect(button).toBeDisabled();
  const correct = ["lookup", "summary", "lookup", "summary", "summary", "lookup"];
  for (const [i, value] of correct.entries())
    await labels.nth(i).locator(`input[value="${i === 0 ? "summary" : value}"]`).check();
  await button.click();
  await expect(lab).toContainText("Your choices matched 5 of 6");
  await expect(lab).toContainText("The router matched 4 of 6");
  const issue = lab.getByLabel(/Case 3 used the correct route/);
  await issue.selectOption("generation");
  await expect(lab).toContainText("Check the retrieved passages");
  await expect(add).toHaveCount(0);
  await labels.first().locator('input[value="lookup"]').check();
  await expect(issue).toHaveCount(0);
  await expect(lab).not.toContainText("The router matched");
  await button.click();
  await expect(lab).toContainText("Your choices matched 6 of 6");
  await expect(issue).toHaveValue("");
  await issue.selectOption("retrieval");
  await expect(evidence).toHaveValue("");
  for (const [name, phrase] of [
    ["中文 繁體中文", "分流器有 4／6"],
    ["日本語 日本語", "ルーターの処理は6件中4件"],
    ["EN English", "The router matched 4 of 6"],
  ]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(lab).toContainText(phrase);
    await expect(labels.first().locator('input[value="lookup"]')).toBeChecked();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
      .toBeLessThanOrEqual(0);
  }
  const limit = Number(await evidence.getAttribute("maxlength"));
  expect(limit).toBeGreaterThan(100);
  await evidence.fill("x".repeat(limit));
  await expect(add).toBeDisabled();
  const note = "Private essay fragment";
  await evidence.fill(note);
  const wait = page.waitForEvent("download");
  await lab.getByRole("button", { name: "Download comparison results (TXT)" }).click();
  const file = await wait;
  const text = await readFile(await file.path(), "utf8");
  expect(text).toContain("Your choices matched 6 of 6");
  expect(text).toContain("The router matched 4 of 6");
  expect(text).toContain("Simulated route · Summarize documents");
  expect(text).not.toContain(note);
  await add.click();
  await expect(add).toBeDisabled();
  await expect(evidence).toHaveValue(/^Private essay fragment\n\nSimulated RAG exercise/);
  expect(await evidence.inputValue()).not.toContain("Your choices");
  expect(writes).toEqual([]);
});

test("compares acceptance rules and shares only labeled simulated outcomes on request", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  const sample = {
    ...alpha,
    title: "Spec-Driven Development with Coding Agents",
    url: "https://www.deeplearning.ai/courses/spec-driven-development-with-coding-agents",
    skills: ["agents", "product"],
    source: { ...alpha.source, isDemo: false },
  };
  await page.route(new RegExp(`/api/v1/courses/${sample.id}/?$`), (route) =>
    route.fulfill({ json: { data: sample } }),
  );
  const writes: string[] = [];
  const note = "private request note";
  page.on("request", (r) => {
    if (
      (r.method() !== "GET" && r.url().includes("/api/")) ||
      decodeURIComponent(r.url()).includes(note)
    )
      writes.push(r.method());
  });
  await page.goto(`/warmup/?course=${sample.id}&courseVersion=${sample.versionId}&workSample=1`);
  const evidence = page.getByLabel("Outcome and supporting evidence");
  await evidence.fill(note);
  const lab = page
    .locator("details")
    .filter({ has: page.locator("summary", { hasText: "Run six acceptance tests" }) });
  await lab.locator("summary").click();
  const compare = lab.getByRole("button", { name: "Compare rules" });
  await compare.click();
  await expect(lab).toContainText("Failing cases · C, D");
  await lab.getByLabel("Require permission").check();
  await expect(lab).not.toContainText("Failing cases");
  await lab.getByLabel("Minimum score for a draft").selectOption("80");
  const approved = lab.getByLabel("Require an approved reference");
  await approved.uncheck();
  await compare.click();
  await expect(lab).toContainText("Previously passing cases that now fail · E");
  const add = lab.getByRole("button", { name: "Add simulated results to this answer" });
  await expect(add).toHaveCount(0);
  await approved.check();
  await compare.click();
  await expect(lab).toContainText("the original rule passed 4 and your rule passed 6");
  await expect(evidence).toHaveValue(note);
  await add.click();
  await expect(add).toBeDisabled();
  await expect(evidence).toHaveValue(/^private request note\n\nSimulation · Of 6 tests/);
  const pending = page.waitForEvent("download");
  await lab.getByRole("button", { name: "Download comparison results (TXT)" }).click();
  const contents = await readFile((await (await pending).path())!, "utf8");
  expect(contents).toContain("C · Permission confirmed · Approved reference · 80");
  expect(contents).not.toContain(note);
  await lab.getByRole("button", { name: "Restore original rule" }).click();
  await expect(add).toHaveCount(0);
  await expect(evidence).toHaveValue(/Simulation · Of 6 tests/);
  await expect(lab.getByRole("combobox")).toHaveValue("81");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(writes).toEqual([]);
});

test("prioritizes a complete course title and preserves the order of related matches", async ({
  page,
}) => {
  await setup(page, async (route) => {
    await route.fulfill({ json: result([later, beta, alpha]) });
    return true;
  });
  await page.goto("/courses/?q=Alpha+Fixture");
  await expect(page.locator(".learning-card h3")).toHaveText([alpha.title, later.title, beta.title]);
  await page.getByRole("button", { name: "Reset course filters" }).click();
  await expect(page.locator(".learning-card h3")).toHaveText([later.title, beta.title, alpha.title]);
});

test("reopens the exact lesson from a saved answer using only public catalog pages", async ({
  page,
}) => {
  const course = {
    ...alpha,
    url: "https://www.deeplearning.ai/courses/building-your-own-database-agent",
    skills: ["sql"],
    source: { ...alpha.source, isDemo: false },
  };
  let mode = "exact";
  const queries: string[] = [];
  await setup(page, async (route, url) => {
    queries.push(url.search);
    const json = url.pathname.includes(course.id)
      ? { data: course }
      : url.searchParams.has("cursor")
        ? {
            ...result(mode === "duplicate" ? [course, { ...course, id: beta.id }] : [course]),
            revision: mode === "changed" ? 2 : 1,
          }
        : result([alpha], "next");
    await route.fulfill({ json });
    return true;
  });
  await page.goto(
    `/warmup/?course=${course.id}&courseVersion=${course.versionId}&lesson=sql-database-connection`,
  );
  const field = page.locator("#warmup-action");
  const label = "Draft or review file (JSON)";
  const entry = page.getByText("Continue a saved answer", { exact: true });
  const input = page.getByLabel(label);
  await expect(entry).toBeVisible();
  await field.fill("lesson-evidence-marker");
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download reusable draft (JSON)" }).click();
  const bytes = await readFile((await (await pending).path())!);
  const file = { name: "lesson.json", mimeType: "application/json", buffer: bytes };
  const decoded = JSON.parse(bytes.toString());
  expect(decoded.course.lesson).toEqual("Connecting to a SQL Database");
  await entry.click();
  await input.setInputFiles(file);
  await expect(page.getByRole("button", { name: "Compare without copying" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue editing this answer" })).toHaveCount(0);
  await input.setInputFiles({
    ...file,
    buffer: Buffer.from(JSON.stringify({ ...decoded, question: "This is a different question." })),
  });
  await expect(page.getByText(/does not match a single current/)).toBeVisible();
  await expect(field).toHaveValue("lesson-evidence-marker");
  page.once("dialog", (dialog) => dialog.accept());
  await page.goto("/warmup/?path=data-engineering");
  await expect(page.locator("#warmup-career")).toHaveValue("data-engineering");
  await field.fill("general-marker");
  queries.length = 0;
  await entry.click();
  await input.setInputFiles(file);
  const find = page.getByRole("button", { name: "Find the matching exercise" });
  await expect(find).toBeVisible();
  expect(queries).toEqual([]);
  mode = "changed";
  await find.click();
  await expect(page.getByText(/full course catalog could not/)).toBeVisible();
  mode = "duplicate";
  await find.click();
  await expect(page.getByText(/does not match a single current/)).toBeVisible();
  await expect(field).toHaveValue("general-marker");
  mode = "exact";
  await input.setInputFiles(file);
  await find.click();
  await page.getByRole("button", { name: "Continue editing this answer" }).click();
  await expect(field).toHaveValue("lesson-evidence-marker");
  await field.fill("new result marker");
  await page.getByRole("button", { name: "Back to my other questions" }).click();
  await expect(field).toHaveValue("general-marker");
  await page.getByRole("button", { name: /Return to Alpha fixture/ }).click();
  await expect(field).toHaveValue("new result marker");
  expect(queries).toEqual(["", "?cursor=next", "", "?cursor=next", "", "?cursor=next"]);
});

test("checks recommendation hits by group, reproduces counts and previews a labeled decision", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 850 });
  const writes: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "GET") writes.push(request.url());
  });
  await page.goto("/courses/recommendation-review/");
  await expect(page.getByRole("heading", { name: "Compare two recommenders" })).toBeVisible();
  const check = page.getByRole("button", { name: "Check my rollout decision" });
  await expect(check).toBeDisabled();
  await expect(page.getByText("6/8 · 75%")).toBeVisible();
  await page.getByText("Check the eight ranks").click();
  const py = page.waitForEvent("download");
  await page.getByRole("button", { name: "Reproduce the hit counts in Python" }).click();
  const result = spawnSync("python3", [(await (await py).path())!], { encoding: "utf8" });
  expect(result.status).toBe(0);
  expect(result.stdout).toContain("Hit@3 all: 4/8 -> 6/8");
  expect(result.stdout).toContain("Hit@3 new: 3/3 -> 1/3");
  expect(result.stdout).toContain("Hit@1 all: 3/8 -> 2/8");
  await page.getByLabel("Switch everyone to the proposed model").check();
  await check.click();
  await expect(page.getByText("Check the new listener group again.")).toBeVisible();
  await page.getByLabel("First track only").check();
  await expect(check).toBeDisabled();
  const explain = page.getByRole("link", { name: "Explain my recommendation decision" });
  await expect(explain).toHaveCount(0);
  await page.getByLabel(/investigate new listeners/).check();
  await check.click();
  await expect(page.getByText(/overall hits fall from 3 to 2/)).toBeVisible();
  const txt = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download my recommendation review" }).click();
  const notes = await readFile((await (await txt).path())!, "utf8");
  expect(notes).toContain("Simulation only");
  expect(notes).toContain("New listeners · Current 2/3 · Proposed 0/3");
  for (const language of ["中文 繁體中文", "日本語 日本語", "EN English"]) {
    await page.getByRole("button", { name: language, exact: true }).click();
    await expect(page.locator('a[href="/warmup/?ranking=1-hold"]')).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
      .toBeLessThanOrEqual(0);
  }
  await explain.click();
  await expect(page.locator("#warmup-evidence")).toBeEmpty();
  await page.getByText("Preview simulated recommendation results").click();
  await page.getByRole("button", { name: "Add simulated results to this answer" }).click();
  await expect(page.locator("#warmup-evidence")).toHaveValue(notes);
  expect(writes).toEqual([]);
});

test("looks up only a chosen public topic for a personal interview question", async ({ page }) => {
  const queries: Record<string, string>[] = [];
  const leaks: string[] = [];
  page.on("request", (r) => {
    if (/PrivateCheck478|PrivateText478/.test(r.url() + (r.postData() ?? "")))
      leaks.push(r.method());
  });
  await page.setViewportSize({ width: 320, height: 780 });
  const python = "AI Python for Beginners";
  await setup(page, async (route, url) => {
    queries.push(Object.fromEntries(url.searchParams));
    await route.fulfill({
      json: result(
        url.searchParams.get("q") === python
          ? [
              {
                ...alpha,
                title: python,
                url: "https://www.deeplearning.ai/courses/ai-python-for-beginners/",
                skills: ["python"],
                source: { ...alpha.source, isDemo: false },
              },
            ]
          : [],
      ),
    });
    return true;
  });
  await page.goto("/warmup/");
  const add = async (question: string) => {
    await page.getByText("Practice my own question", { exact: true }).click();
    await page.locator("#personal-question").fill(question);
    await page.getByRole("button", { name: "Practice this question", exact: true }).click();
    await expect(page.getByRole("heading", { name: question, exact: true })).toBeFocused();
    return page.locator("#warmup-question").inputValue();
  };
  const first = await add(
    "PrivateCheck478: How would you validate a CSV file with Python before deploying machine learning models?",
  );
  const answer = page.locator("#warmup-action");
  await answer.fill("PrivateText478");
  const summary = page.getByText("DeepLearning.AI practice for my question", { exact: true });
  await summary.click();
  const panel = page.locator("details").filter({ has: summary });
  const pick = (name: string) => panel.getByRole("button", { name, exact: true });
  await expect(pick(python)).toBeVisible();
  await expect(pick("Machine Learning in Production")).toBeVisible();
  expect(queries).toEqual([]);
  await pick(python).click();
  await expect(panel).toContainText("Using files in Python");
  await panel.getByLabel("Time for one exercise").selectOption("60");
  await expect(panel).toContainText("Hands-on practice · 55 min");
  const link = panel.getByRole("link", { name: /Practice with this course/ });
  await expect(link).toHaveAttribute("href", /lesson=python-file-handling/);
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(answer).toHaveValue("PrivateText478");
  expect(queries).toEqual([{ q: python }]);
  await pick("Machine Learning in Production").click();
  await expect(panel).toContainText("No reviewed exercise was found for this topic.");
  await expect(panel).not.toContainText("Using files in Python");
  await add("PrivateCheck478 What was your hardest decision?");
  await expect(summary).toHaveCount(0);
  await expect(answer).toHaveValue("");
  await page.locator("#warmup-question").selectOption(first);
  await expect(answer).toHaveValue("PrivateText478");
  await expect(summary).toBeVisible();
  await expect(pick(python)).toBeHidden();
  expect(queries).toEqual([{ q: python }, { q: "Machine Learning in Production" }]);
  expect(leaks).toEqual([]);
});

test("brings a reviewed lesson and challenge forward without forwarding search details", async ({
  page,
}) => {
  const url = "https://www.deeplearning.ai/courses/chatgpt-prompt-eng";
  const title = "ChatGPT Prompt Engineering for Developers";
  const reviewed = {
    ...alpha,
    title,
    skills: ["prompting"],
    url,
    source: { ...alpha.source, isDemo: false },
  };
  const demo = { ...beta, url, skills: ["prompting"] };
  await setup(page, async (route) => {
    await route.fulfill({ json: result([demo, reviewed]) });
    return true;
  });
  await page.setViewportSize({ width: 320, height: 840 });
  await page.goto("/courses/?q=" + encodeURIComponent(title) + "&jobLocation=private-location");
  const jump = page.getByRole("button", { name: /Jump to the matching course/ });
  await jump.click();
  const card = page.locator(".learning-card").first();
  await expect(card.getByRole("heading", { name: title })).toBeFocused();
  const official = card.getByRole("link", { name: /Explore on DeepLearning.AI/ });
  await expect(official).toHaveAttribute(
    "href",
    url + "?utm_source=rolefoundry&utm_medium=referral&utm_campaign=course_catalog",
  );
  await expect(official).toHaveAttribute("target", "_blank");
  await expect(official).toHaveAttribute("rel", "noopener noreferrer");
  await expect(official).toBeInViewport();
  await expect(card.getByRole("link", { name: /One-minute interview challenge/ })).toHaveAttribute(
    "href",
    "/courses/challenges/prompt-testing/",
  );
  const unreviewed = page.locator(".learning-card").last();
  await expect(unreviewed.getByRole("link", { name: /Open official resource/ })).toHaveAttribute(
    "href",
    url,
  );
  await expect(
    unreviewed.getByRole("link", { name: /One-minute interview challenge/ }),
  ).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("keeps provider parameters, partner links and uncertain resources intact", async ({
  page,
}) => {
  const urls = [
    "https://www.deeplearning.ai/courses/agentic-ai?view=overview",
    "https://www.deeplearning.ai/courses/agentic-ai#lessons",
    "https://www.deeplearning.ai/specializations/data-analytics",
    "https://learn.deeplearning.ai/courses/agentic-ai",
    "https://www.deeplearning.ai/courses/agentic-ai",
  ];
  await setup(page, async (route) => {
    await route.fulfill({
      json: result(
        urls.map((url, i) => ({
          ...resource(i + 1, "Sample " + i),
          url,
          source: { ...alpha.source, isDemo: false },
          availability: i === 4 ? "uncertain" : "available",
        })),
      ),
    });
    return true;
  });
  await page.goto("/courses/?q=private-search");
  const cards = page.locator(".learning-card");
  await expect(cards).toHaveCount(urls.length);
  for (const [i, url] of urls.entries()) {
    const official = cards
      .nth(i)
      .getByRole("link", { name: /Explore on DeepLearning.AI|Open official resource/ });
    await expect(official).toHaveAttribute(
      "href",
      i === 2
        ? url + "?utm_source=rolefoundry&utm_medium=referral&utm_campaign=course_catalog"
        : url,
    );
  }
});
