import { test, expect } from "@playwright/test";

const catalogEnabled = process.env.ROLEFOUNDRY_CATALOG_ENABLED === "true";
test.use({ reducedMotion: "reduce" });

test("demo navigation omits the unavailable public catalog", async ({ page }) => {
  test.skip(catalogEnabled, "Checks the catalog-disabled demo.");
  await page.goto("/learning/");
  await expect(page.locator("#workspace-navigation a[href$='/courses/']")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Quick navigation", exact: true }),
  ).toHaveAttribute("aria-keyshortcuts", "Control+K Meta+K");
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Quick navigation", exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("a[href$='/courses/']")).toHaveCount(0);
});

test("public course navigation works in three languages on desktop and mobile", async ({
  page,
}) => {
  test.skip(!catalogEnabled, "Requires the public catalog route.");
  await page.route("**/api/v1/skills**", (route) =>
    route.fulfill({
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
    }),
  );
  await page.route("**/api/v1/courses**", (route) =>
    route.fulfill({ json: { data: [], nextCursor: null, revision: 1, dictionaryVersion: 1 } }),
  );
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/learning/");
  const courseLink = page.locator("#workspace-navigation a[href$='/courses/']");
  await expect(courseLink).toHaveAccessibleName("Learning");
  await expect(courseLink).toHaveAttribute("aria-current", "location");
  await expect(page.locator("#workspace-navigation a[href='/learning/']")).toHaveCount(0);
  await courseLink.click();
  await expect(page).toHaveURL(/\/courses\/$/);
  await expect(courseLink).toHaveAttribute("aria-current", "page");
  await expect(page.locator(".breadcrumb strong")).toHaveText("Course resources");
  if (process.env.ROLEFOUNDRY_IDENTITY_ENABLED === "true") {
    await page.getByRole("link", { name: "My learning plan", exact: true }).click();
    await expect(page).toHaveURL(/\/learning\/$/);
    await expect(courseLink).toHaveAttribute("aria-current", "location");
    await page.getByRole("link", { name: "Course resources", exact: true }).click();
    await expect(page).toHaveURL(/\/courses\/$/);
  }
  for (const [language, navLabel, label, quick, close, open] of [
    [
      "EN English",
      "Learning",
      "Course resources",
      "Quick navigation",
      "Close navigation",
      "Open navigation",
    ],
    ["中文 繁體中文", "學習", "課程資源", "快速導覽", "關閉導覽", "開啟導覽"],
    [
      "日本語 日本語",
      "学習",
      "コース資料",
      "クイックナビゲーション",
      "ナビゲーションを閉じる",
      "ナビゲーションを開く",
    ],
  ]) {
    await page.getByRole("button", { name: language, exact: true }).click();
    await expect(courseLink).toHaveAccessibleName(navLabel);
    await expect(page.locator(".breadcrumb strong")).toHaveText(label);
    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog", { name: quick, exact: true });
    await expect(dialog).toBeVisible();
    await dialog.locator("input[type='search']").fill(label);
    await expect(dialog.getByRole("link")).toHaveCount(1);
    await expect(dialog.getByRole("link", { name: label, exact: true })).toHaveAttribute(
      "href",
      "/courses/",
    );
    await dialog.getByRole("button", { name: close, exact: true }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: open, exact: true }).click();
    await expect(courseLink).toBeVisible();
    await courseLink.click();
    await expect(page.getByRole("button", { name: open, exact: true })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    await expect(courseLink).toHaveAttribute("aria-current", "page");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.setViewportSize({ width: 1280, height: 900 });
  }
});

test("brings mobile visitors to the filtered catalog while preserving explicit project links", async ({
  page,
}) => {
  test.skip(!catalogEnabled, "Requires the public catalog route.");
  await page.setViewportSize({ width: 320, height: 800 });
  await page.route("**/api/v1/skills**", (route) => route.fulfill({ status: 503 }));
  await page.route("**/api/v1/courses**", (route) =>
    route.fulfill({ json: { data: [], nextCursor: null, revision: 1, dictionaryVersion: 1 } }),
  );
  await page.goto("/courses/?skill=python&jobLocation=Taipei");
  const heading = page.getByRole("heading", { name: "Reviewed course resources", exact: true });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  await expect(page.getByLabel("Course skill filter")).toHaveValue("python");
  await expect(page.getByLabel("Location for job links")).toHaveValue("Taipei");
  await page.goto("/courses/?skill=sql#interview-projects");
  const projects = page.locator("#interview-projects");
  await expect(page.getByLabel("Course skill filter")).toHaveValue("sql");
  await expect(projects).toBeInViewport();
  await expect(heading).not.toBeFocused();
  await page.goto("/courses/");
  const links = page.getByRole("navigation", { name: "Course page shortcuts" });
  await expect(links).toBeInViewport();
  await links.getByRole("link", { name: "Course search" }).click();
  const input = page.locator("#course-search");
  await expect(input).toBeFocused();
  await expect(input).toBeInViewport();
  await links.getByRole("link", { name: "Interview projects" }).click();
  await expect(projects).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("shares the localized challenge without answer, browser preference or referral data", async ({
  page,
}) => {
  test.skip(!catalogEnabled, "Needs public challenge routes.");
  await page.setViewportSize({ width: 320, height: 840 });
  await page.addInitScript(() => {
    localStorage.setItem("rolefoundry.locale.v1", "ja");
    Object.defineProperty(navigator, "share", {
      value: async (data: ShareData) => Reflect.set(window, "shared", data),
    });
  });
  const path = "/courses/challenges/rag-citations/";
  const base = "https://rolefoundry.vercel.app" + path;
  const response = await page.goto(path + "zh-tw/?search=private-marker#answer");
  expect(await response!.text()).toContain("引對了文件，為什麼還答錯？");
  const article = page.locator('article[aria-labelledby="challenge-title"]');
  await expect(article.locator("h1")).toHaveText("引對了文件，為什麼還答錯？");
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-TW");
  expect(await page.evaluate(() => localStorage.getItem("rolefoundry.locale.v1"))).toBe("ja");
  await article.getByRole("group").getByRole("button").nth(1).click();
  const card = article.locator("a[download]");
  await expect(card).toHaveAttribute("href", "/challenges/rag-citations-zh-tw.jpg");
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    "https://rolefoundry.vercel.app/challenges/rag-citations-zh-tw.jpg",
  );
  await article.getByRole("button", { name: "邀朋友挑戰" }).click();
  const payload = await page.evaluate(() => Reflect.get(window, "shared"));
  expect(payload).toEqual({
    url: base + "zh-tw/",
    title: "引對了文件，為什麼還答錯？",
    text:
      "一分鐘面試挑戰 · 引對了文件，為什麼還答錯？\n\n" +
      (await article.locator("#challenge-scenario").textContent()),
  });
  await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
  await expect(card).toHaveAttribute("href", "/challenges/rag-citations-ja.jpg");
  await article.getByRole("button", { name: "友達に出題する" }).click();
  expect(await page.evaluate(() => Reflect.get(window, "shared").url)).toBe(base + "ja/");
  await expect(article.getByRole("group").getByRole("button").nth(1)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await article.locator('a[href="/courses/challenges/prompt-testing/ja/"]').first().click();
  await expect(article.locator("h1")).toHaveText("新しいプロンプトは別の例でも通用する？");
  await expect(article.locator("[aria-pressed=true]")).toHaveCount(0);
});

test("offers manual invitation text only when the visitor requests sharing", async ({ page }) => {
  test.skip(!catalogEnabled, "Needs public challenge routes.");
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: undefined });
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async () => {
          throw Error("blocked");
        },
      },
    });
  });
  await page.goto("/courses/challenges/llm-latency/?q=private-marker");
  const field = page.getByLabel("Copy this invitation");
  await expect(field).toHaveCount(0);
  await page.getByRole("button", { name: "Copy invitation" }).click();
  await expect(field).toHaveValue(
    /https:\/\/rolefoundry.vercel.app\/courses\/challenges\/llm-latency\/$/,
  );
  expect(await field.inputValue()).not.toContain("private-marker");
});

test("downloads only the chosen public topics, lessons and exercises for later study", async ({
  page,
}) => {
  test.skip(!catalogEnabled, "Needs public challenge routes.");
  await page.goto("/courses/challenges/prompt-testing/?q=private-marker");
  const article = page.locator('article[aria-labelledby="challenge-title"]');
  const discussion = article.locator('a[href^="https://community.deeplearning.ai/"]');
  await expect(discussion).toHaveCount(0);
  await article.getByRole("group").getByRole("button").nth(2).click();
  await expect(discussion).toHaveAttribute(
    "href",
    "https://community.deeplearning.ai/c/short-course-q-a/chatgpt-prompt-engineering-for-developers/325",
  );
  await article.getByRole("button", { name: "Plan a study session" }).click();
  const start = article.getByLabel("Start in your local time");
  const save = article.getByRole("button", { name: "Download study calendar (.ics)" });
  await start.fill("2020-05-12T10:00");
  await save.click();
  await expect(article.getByRole("alert")).toBeVisible();
  await start.fill("2096-02-28T17:30");
  await article.getByRole("checkbox").check();
  await expect(article.locator("time")).toHaveCount(3);
  const pending = page.waitForEvent("download");
  await save.click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe("rolefoundry-study.ics");
  const text = (
    await (await import("node:fs/promises")).readFile(await download.path(), "utf8")
  ).replace(/\r\n /g, "");
  expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(3);
  expect(text.match(/DURATION:PT25M/g)).toHaveLength(3);
  expect(text.match(/utm_campaign=study_calendar/g)).toHaveLength(3);
  expect(text.match(/https:\/\/www\.deeplearning\.ai\/courses\//g)).toHaveLength(3);
  expect(
    text
      .match(/https:\/\/rolefoundry\.vercel\.app\/courses\/challenges\/[a-z-]+\//g)
      ?.map((href) => href.split("/").at(-2)),
  ).toEqual(["prompt-testing", "llm-latency", "rag-citations"]);
  expect(text).not.toContain("private-marker");
  expect(text).not.toContain("Strong choice");
});

test("opens a public challenge for a private rehearsal in the requested language", async ({
  page,
  context,
}) => {
  test.skip(!catalogEnabled, "Needs public challenge routes.");
  await page.setViewportSize({ width: 320, height: 844 });
  const leaks: string[] = [];
  context.on("request", (request) => {
    if (request.url().includes("private-marker") || request.postData()?.includes("private-marker"))
      leaks.push(request.method());
  });
  await page.goto("/warmup/");
  await page.getByText("Practice my own question", { exact: true }).click();
  await page
    .locator("#personal-question")
    .fill("private-marker How do you evaluate a RAG pipeline with unsupported citations?");
  await page.getByRole("button", { name: "Practice this question", exact: true }).click();
  await page.locator("#warmup-action").fill("private-marker");
  const study = page
    .locator("details")
    .filter({ has: page.getByText("DeepLearning.AI practice for my question", { exact: true }) });
  if (await study.count()) await study.locator("summary").click();
  const link = page.locator('a[href^="/courses/challenges/"]');
  await expect(link).toHaveAttribute("href", "/courses/challenges/rag-citations/");
  await page.getByRole("button", { name: "中文 繁體中文", exact: true }).click();
  await expect(link).toHaveAttribute("href", "/courses/challenges/rag-citations/zh-tw/");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const opening = context.waitForEvent("page");
  await link.click();
  const quiz = await opening;
  await expect(quiz.locator("#challenge-title")).toHaveText("引對了文件，為什麼還答錯？");
  await quiz.goto("/courses/challenges/rag-citations/");
  await expect(quiz.locator('article[aria-labelledby="challenge-title"]')).toHaveAttribute(
    "lang",
    "en",
  );
  await expect(quiz.getByRole("button", { name: "Copy challenge link" })).toBeVisible();
  expect(await quiz.evaluate(() => localStorage.getItem("rolefoundry.locale.v1"))).toBe("zh-TW");
  await expect(page.locator("#warmup-action")).toHaveValue("private-marker");
  expect(leaks).toEqual([]);
});

test("turns work preferences into an explicit career guide without background referrals", async ({
  page,
}) => {
  test.skip(!catalogEnabled, "Requires the public course catalog.");
  await page.setViewportSize({ width: 320, height: 800 });
  const outbound: string[] = [];
  page.on("request", (req) => {
    if (new URL(req.url()).hostname.endsWith("deeplearning.ai")) outbound.push(req.url());
  });
  await page.addInitScript(() => {
    localStorage.setItem("rolefoundry.locale.v1", "ja");
    Object.defineProperty(navigator, "clipboard", { value: undefined });
  });
  const response = await page.goto("/courses/role-finder/zh-tw/?q=private-marker");
  expect(await response!.text()).toContain("我適合先試哪種 AI 工作？");
  const article = page.locator('article[aria-labelledby="finder-title"]');
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-TW");
  await article.getByRole("button", { name: /把雜亂紀錄/ }).click();
  await article.getByRole("button", { name: /修復匯入失敗/ }).click();
  await expect(article.getByRole("heading", { name: "資料工程", exact: true })).toBeFocused();
  expect(await page.evaluate(() => localStorage.getItem("rolefoundry.locale.v1"))).toBe("ja");
  const course = article.locator('a[href^="https://www.deeplearning.ai/"]');
  await expect(course).toHaveAttribute(
    "href",
    "https://www.deeplearning.ai/specializations/data-engineering?utm_source=rolefoundry&utm_medium=referral&utm_campaign=role_finder",
  );
  await expect(course).toHaveAttribute("rel", "noopener noreferrer");
  await expect(article.locator('a[href^="/jobs/"]')).toHaveAttribute(
    "href",
    "/jobs/?specialization=data-engineering",
  );
  await expect(article.locator('a[href^="/warmup/"]')).toHaveAttribute(
    "href",
    "/warmup/?path=data-engineering&prompt=1",
  );
  await article.getByRole("button", { name: "複製這份職涯指南" }).click();
  const copy = await article.locator("textarea").inputValue();
  expect(copy).toContain(
    "https://rolefoundry.vercel.app/courses/role-finder/zh-tw/#role=data-engineering",
  );
  expect(copy).not.toContain("private-marker");
  await page.getByRole("button", { name: "EN English", exact: true }).click();
  await expect(
    article.getByRole("heading", { name: "Data engineering", exact: true }),
  ).toBeVisible();
  await expect(article.locator("textarea")).toHaveCount(0);
  await article.getByRole("button", { name: /Compare the other direction/ }).click();
  await expect(course).toHaveAttribute("href", /specializations\/data-analytics\?/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.goto("/courses/role-finder/ja/#role=ai-design-content");
  await expect(course).toHaveAttribute("href", /courses\/chatgpt-prompt-eng\?/);
  expect(outbound).toEqual([]);
});

test("projects a timed session without sending answers to the group or course", async ({
  page,
}) => {
  test.skip(!catalogEnabled, "Requires the public catalog.");
  const visits: string[] = [];
  await page.clock.install();
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "clipboard", { value: undefined }),
  );
  page.on("request", (req) => {
    if (new URL(req.url()).hostname.endsWith("deeplearning.ai")) visits.push(req.url());
  });
  await page.goto("/courses/challenges/prompt-testing/?q=private-marker#answer");
  const host = page.getByRole("button", { name: "Host a three-question session" });
  const choice = page.getByRole("button", { name: /Score both prompts/ });
  await choice.click();
  await host.click();
  const d = page.getByRole("dialog");
  await expect(d.getByRole("timer")).toHaveText("1:00");
  await expect(d.locator("img")).toHaveAttribute("src", "/challenges/prompt-testing-en.svg");
  await d.getByRole("button", { name: "Copy all three questions and links" }).click();
  const handout = await d.locator("textarea").inputValue();
  expect(handout.match(/https:\/\/rolefoundry\.vercel\.app\/courses\/challenges\//g)).toHaveLength(
    3,
  );
  expect(handout).not.toMatch(/private-marker|utm_|Score both prompts|Strong choice/);
  await d.getByRole("button", { name: "Start timer" }).click();
  await page.clock.fastForward(61000);
  await expect(d.getByRole("timer")).toHaveText("0:00");
  await expect(d.getByRole("status")).toHaveText("Discuss your reasoning now.");
  const course = d.locator('a[href^="https://www.deeplearning.ai/"]');
  await expect(course).toHaveCount(0);
  await d.getByRole("button", { name: "Reveal the reasoning" }).click();
  await expect(course).toHaveAttribute(
    "href",
    /\/courses\/chatgpt-prompt-eng\?utm_source=rolefoundry&.*utm_campaign=study_group&utm_content=prompt-testing$/,
  );
  await d.getByRole("button", { name: "Next round" }).click();
  await expect(d.locator("h2")).toBeFocused();
  await expect(d.getByRole("timer")).toHaveText("1:00");
  await expect(course).toHaveCount(0);
  await expect(d.locator("img")).toHaveAttribute("src", "/challenges/llm-latency-en.svg");
  await page.keyboard.press("Escape");
  await expect(d).toHaveCount(0);
  await expect(choice).toHaveAttribute("aria-pressed", "true");
  expect(visits).toEqual([]);
});

test("downloads the selected project's fictional data and a matching notebook", async ({
  page,
}) => {
  test.skip(!catalogEnabled, "Requires the public career guide.");
  await page.setViewportSize({ width: 320, height: 810 });
  await page.goto("/courses/role-finder/?q=private-marker#role=data-engineering");
  const panel = page.locator('article[aria-labelledby="finder-title"] details');
  await panel.locator("summary").click();
  await expect(panel.getByRole("heading", { name: "Replay an order import" })).toBeVisible();
  const table = await panel
    .locator("tr")
    .evaluateAll(
      (trs) =>
        trs
          .map((tr) => [...tr.querySelectorAll("th,td")].map((cell) => cell.textContent).join(","))
          .join("\r\n") + "\r\n",
    );
  async function file(label: string, extension: string) {
    const pending = page.waitForEvent("download");
    await panel.getByRole("button", { name: label }).click();
    const download = await pending;
    expect(download.suggestedFilename()).toBe("rolefoundry-data-engineering." + extension);
    return (await import("node:fs/promises")).readFile(await download.path(), "utf8");
  }
  expect(await file("Download sample CSV", "csv")).toBe(table);
  const raw = await file("Download Python notebook", "ipynb");
  expect(raw).not.toContain("private-marker");
  const nb = JSON.parse(raw);
  expect(nb.cells[1].source).toContain(JSON.stringify(table.trimEnd().replaceAll("\r\n", "\n")));
  expect(nb.cells[3].source).toContain("assert replay(rows)");
  expect(nb.cells.at(-1).source).toContain(
    "https://www.deeplearning.ai/specializations/data-engineering?utm_source=rolefoundry&utm_medium=referral&utm_campaign=portfolio_lab",
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("opens a trilingual case directly and shares only its public question", async ({ page }) => {
  test.skip(!catalogEnabled, "Requires the public portfolio exercises.");
  const visits: string[] = [];
  await page.route("https://www.deeplearning.ai/**", (route) => {
    visits.push(route.request().url());
    return route.abort();
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (value: string) => sessionStorage.setItem("quiz-link", value) },
    });
  });
  await page.setViewportSize({ width: 320, height: 840 });
  const path = "/courses/portfolio-labs/zh-tw/";
  await page.goto(path + "?s=private-marker#lab=data-analytics-science");
  const region = page.locator('article[aria-labelledby="lab-title"]');
  await expect(region.locator("#case-title")).toHaveText("檢查轉換率");
  const choices = region.locator("fieldset button");
  const course = region.locator('a[href^="https://www.deeplearning.ai/"]');
  await expect(course).toHaveCount(0);
  await choices.nth(1).click();
  await expect(region.locator("[data-correct=false]")).toContainText("V4");
  await choices.filter({ hasText: "一樣高" }).click();
  await expect(region.locator("[data-correct=true]")).toBeVisible();
  await expect(course).toHaveAttribute(
    "href",
    /\?utm_source=rolefoundry&utm_medium=referral&utm_campaign=portfolio_quiz&utm_content=data-analytics-science$/,
  );
  await expect(course).toHaveAttribute("rel", "noopener noreferrer");
  await region.getByRole("button", { name: "複製這題的連結" }).click();
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("quiz-link")))
    .toBe("https://rolefoundry.vercel.app" + path + "#lab=data-analytics-science");
  await region.getByRole("combobox").selectOption("data-engineering");
  await expect(region.locator("#case-title")).toBeFocused();
  await expect(course).toHaveCount(0);
  await expect(region.locator("button[aria-pressed=true]:visible")).toHaveCount(0);
  await page.getByRole("button", { name: "EN English", exact: true }).click();
  await expect(region.locator("#case-title")).toHaveText("Replay an order import");
  await region.locator("summary").click();
  const pending = page.waitForEvent("download");
  await region.getByRole("button", { name: "Download Python notebook" }).click();
  const file = await pending;
  const { readFile } = await import("node:fs/promises");
  const sample = await readFile("examples/portfolio-labs/data-engineering.ipynb", "utf8");
  expect(await readFile(await file.path(), "utf8")).toBe(sample);
  await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
  await expect(region).toHaveAttribute("lang", "ja");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(visits).toEqual([]);
});

test("compares two fixed rework costs without exporting the answer or a private query", async ({
  page,
}) => {
  test.skip(!catalogEnabled, "Requires the portfolio library.");
  await page.setViewportSize({ width: 320, height: 840 });
  await page.goto("/courses/portfolio-labs/?q=private-marker#lab=ai-product-consulting");
  const art = page.locator('article[aria-labelledby="lab-title"]');
  await expect(art.locator("#case-title")).toHaveText("Scope a support pilot");
  await art.locator("fieldset button").nth(1).click();
  await art.getByText("What if you changed one thing?", { exact: true }).click();
  const results = art.locator("dd");
  await art.getByRole("button", { name: "6 min per rework", exact: true }).click();
  await expect(results.last()).toContainText("New result2");
  await art.getByRole("button", { name: "12 min per rework", exact: true }).click();
  await expect(results.last()).toContainText("New result-10");
  const pending = page.waitForEvent("download");
  await art.getByRole("button", { name: "Download the comparison" }).click();
  const file = await pending;
  const content = await (await import("node:fs/promises")).readFile(await file.path(), "utf8");
  expect(content).toContain("14 → -10");
  expect(content).toContain("Practice on fictional data");
  expect(content).toContain("utm_campaign=portfolio_comparison");
  expect(content).not.toContain("private-marker");
  await art.getByRole("button", { name: "Try another case" }).click();
  await expect(art.locator("#case-title")).toHaveText("Route invoice exceptions");
  await expect(results).toHaveCount(0);
});

test("exports only the chosen comparison and the visitor's notes to an offline case study", async ({
  page,
}) => {
  test.skip(!catalogEnabled, "Requires the portfolio library.");
  const privateText = "local-note <em>my decision</em> & next steps";
  const external: string[] = [];
  page.on("request", (req) => {
    if (
      req.url().includes("deeplearning.ai/") ||
      req.url().includes("local-note") ||
      req.postData()?.includes("local-note")
    )
      external.push(req.method());
  });
  await page.setViewportSize({ width: 320, height: 860 });
  await page.goto("/courses/portfolio-labs/?q=private-query#lab=ai-llm-applications");
  const art = page.locator('article[aria-labelledby="lab-title"]');
  await art.locator("fieldset button").first().click();
  await art.getByText("What if you changed one thing?", { exact: true }).click();
  const first = art.getByRole("button", { name: "Fix Q3", exact: true });
  const second = art.getByRole("button", { name: "Fix Q5", exact: true });
  await first.click();
  await expect(art.getByText(/Why does Q3 now count/)).toBeVisible();
  await art.getByText("Build a case study from this comparison").click();
  const notes = art.getByRole("textbox");
  const save = art.locator("a[download]");
  await notes.nth(0).fill(privateText);
  await notes.nth(1).fill("Only six examples");
  await notes.nth(2).fill("   ");
  await expect(save).toHaveCount(0);
  await notes.nth(2).fill("Repeat on a second policy");
  await expect(save).toBeVisible();
  await second.click();
  await expect(art.getByText(/Why does fixing Q5/)).toBeVisible();
  await expect(notes.first()).toHaveValue("");
  await notes.first().fill("other-variant");
  await first.click();
  await expect(notes.first()).toHaveValue(privateText);
  await expect(art.getByRole("link", { name: "Browse jobs in this field" })).toHaveAttribute(
    "href",
    "/jobs/?specialization=ai-llm-applications",
  );
  const pending = page.waitForEvent("download");
  await save.click();
  const file = await pending;
  const content = await (await import("node:fs/promises")).readFile(await file.path(), "utf8");
  expect(content).toContain("local-note &lt;em&gt;my decision&lt;/em&gt; &amp; next steps");
  expect(content).not.toMatch(/private-query|other-variant|<em>|<script|Q5|Q3 already said/);
  expect(content).toContain("utm_campaign=portfolio_case_study");
  expect(content).toContain("/courses/portfolio-labs/#lab=ai-llm-applications");
  expect(content).toContain("Practice on fictional data");
  expect(
    await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, location.href])),
  ).not.toContain("local-note");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(external).toEqual([]);
});

test("opens the selected workshop round in the page language and saves an offline deck", async ({
  page,
  context,
}) => {
  test.skip(!catalogEnabled, "Requires the public portfolio library.");
  await page.setViewportSize({ width: 320, height: 860 });
  const contacts: string[] = [];
  context.on("request", (request) => {
    if (request.url().includes("deeplearning.ai/")) contacts.push(request.url());
  });
  await page.goto("/courses/portfolio-labs/zh-tw/?source=private-query#lab=data-engineering");
  const entry = page.getByRole("link", { name: /帶一場讀書會/ });
  await expect(entry).toHaveAttribute(
    "href",
    "/portfolio-labs/workshop/zh-tw.html#lab=data-engineering",
  );
  const [deck] = await Promise.all([context.waitForEvent("page"), entry.click()]);
  await expect(deck.locator("html")).toHaveAttribute("lang", "zh-TW");
  const active = deck.locator("section:visible");
  await expect(active).toHaveAttribute("id", "data-engineering");
  await expect(active.locator("a.scan")).toHaveAttribute(
    "href",
    "https://rolefoundry.vercel.app/courses/portfolio-labs/zh-tw/#lab=data-engineering",
  );
  expect(await deck.evaluate(() => document.referrer)).toBe("");
  await expect(active.locator(".reason")).toBeHidden();
  await deck.getByRole("button", { name: "看解析" }).click();
  await expect(active.locator(".reason")).toBeVisible();
  await expect(active.locator("a.course")).toHaveAttribute(
    "href",
    /utm_campaign=portfolio_workshop&utm_content=data-engineering$/,
  );
  await deck.keyboard.press("ArrowRight");
  await expect(active).toHaveAttribute("id", "mlops-platform");
  await expect(active.locator(".reason")).toBeHidden();
  const [download] = await Promise.all([
    deck.waitForEvent("download"),
    deck.locator("#save").click(),
  ]);
  expect(download.suggestedFilename()).toBe("rolefoundry-workshop-zh-tw.html");
  const { readFile } = await import("node:fs/promises");
  expect(await readFile(await download.path())).toEqual(
    await readFile("public/portfolio-labs/workshop/zh-tw.html"),
  );
  expect(contacts).toEqual([]);
  await deck.close();
});

test("role interview drafts stay private across questions, locales, downloads and clipboard fallback", async ({
  page,
}) => {
  test.skip(!catalogEnabled, "Requires public practice pages.");
  await page.setViewportSize({ width: 320, height: 880 });
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("request", (req) => {
    if (
      (req.url() + (req.postData() ?? "")).includes("my-private-answer") ||
      /(?:deeplearning\.ai|greenhouse\.io|lifeattiktok\.com|jobs\.lever\.co)/.test(
        new URL(req.url()).hostname,
      )
    )
      errors.push("Unexpected outbound request");
  });
  await page.addInitScript(() => {
    localStorage.setItem("rolefoundry.locale.v1", "ja");
    Object.defineProperty(navigator, "clipboard", { value: undefined });
  });
  const path = "/courses/role-practice/zh-tw/";
  const response = await page.goto(path + "?from=private-search#case=review-queue");
  expect(await response!.text()).toContain("9 題 AI 求職面試練習");
  const article = page.locator('article[aria-labelledby="practice-title"]');
  await expect(article).toHaveAttribute("lang", "zh-TW");
  await expect(page.locator("link[rel=canonical]")).toHaveAttribute(
    "href",
    "https://rolefoundry.vercel.app" + path,
  );
  await expect(article.getByRole("button", { name: /人工複核/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const first = article.locator("textarea").first();
  await first.fill("my-private-answer");
  await article.getByRole("button", { name: "查看面試追問" }).click();
  await expect(article.locator("textarea")).toHaveCount(2);
  await expect(article.locator("textarea").last()).toBeFocused();
  const checks = article.getByRole("checkbox");
  await expect(checks.last()).toBeDisabled();
  await article.locator("textarea").last().fill("my-private-follow");
  await article.locator("summary").click();
  await expect(article.getByText(/留一部分名額/)).toBeVisible();
  await checks.first().check();
  await expect(article.getByText(/補上一個會讓你改變/)).toBeVisible();
  await article.getByRole("button", { name: /重複的支援/ }).click();
  await expect(first).toHaveValue("");
  await expect(article.locator('a[href^="https://job-boards.greenhouse.io/"]')).toHaveAttribute(
    "rel",
    "noopener noreferrer",
  );
  await article.getByRole("button", { name: /人工複核/ }).click();
  await expect(first).toHaveValue("my-private-answer");
  await expect(checks.first()).toBeChecked();
  await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
  await expect(first).toHaveValue("");
  await first.fill("別の回答");
  await page.getByRole("button", { name: "中文 繁體中文", exact: true }).click();
  await expect(first).toHaveValue("my-private-answer");
  await article.getByRole("button", { name: "只複製題目連結" }).click();
  const clean = "https://rolefoundry.vercel.app" + path + "#case=review-queue";
  await expect(article.getByLabel("請選取並複製題目連結")).toHaveValue(clean);
  const download = page.waitForEvent("download");
  await article.getByRole("button", { name: "下載這題的回答與自評" }).click();
  const { readFile } = await import("node:fs/promises");
  const content = await readFile(await (await download).path(), "utf8");
  expect(content).toContain(clean);
  expect(content).toContain("my-private-answer");
  expect(content).toContain("my-private-follow");
  expect(content).toContain("[x]");
  expect(content).not.toMatch(/private-search|別の回答/);
  await first.fill("changed");
  await expect(checks.first()).not.toBeChecked();
  expect(
    await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, history.state])),
  ).not.toMatch(/my-private-|別の回答/);
  const course = article.locator('a[href^="https://www.deeplearning.ai/"]');
  await expect(course).toHaveAttribute(
    "href",
    "https://www.deeplearning.ai/courses/event-driven-agentic-document-workflows?utm_source=rolefoundry&utm_medium=referral&utm_campaign=role_practice",
  );
  await expect(course).toHaveAttribute("rel", "noopener noreferrer");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.reload();
  await expect(article.getByRole("button", { name: /人工複核/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(first).toHaveValue("");
  expect(errors).toEqual([]);
});

test("copies only the translated public practice URL and exposes the right project", async ({
  page,
}) => {
  test.skip(!catalogEnabled, "Requires public practice pages.");
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (text: string) => sessionStorage.setItem("shared-case", text) },
    }),
  );
  await page.goto("/courses/role-practice/?q=private#case=undo");
  const article = page.locator('article[aria-labelledby="practice-title"]');
  await expect(article.getByRole("button", { name: /Undo an AI edit/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
  await article.getByRole("button", { name: "問題のリンクだけをコピー" }).click();
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("shared-case")))
    .toBe("https://rolefoundry.vercel.app/courses/role-practice/ja/#case=undo");
  await expect(article.locator('a[href^="/courses/portfolio-labs/"]')).toHaveAttribute(
    "href",
    "/courses/portfolio-labs/ja/#lab=ai-design-content",
  );
});

test("role interview decisions keep the first choice separate from private rewrites", async ({
  page,
}) => {
  test.skip(!catalogEnabled, "Requires public practice pages.");
  await page.setViewportSize({ width: 320, height: 850 });
  const leaks: string[] = [];
  page.on("request", (request) => {
    if (
      (request.url() + (request.postData() ?? "")).includes("scratch-secret") ||
      new URL(request.url()).hostname.endsWith("deeplearning.ai")
    )
      leaks.push(request.url());
  });
  await page.goto("/courses/role-practice/?src=ignored#case=late-events");
  const article = page.locator('article[aria-labelledby="practice-title"]');
  const choices = article.locator('[aria-labelledby="practice-scenario"] button');
  const button = (name: string) => article.getByRole("button", { name, exact: true });
  const report = article.getByText("View decision report", { exact: true });
  const getText = async (name: string) => {
    const [file] = await Promise.all([page.waitForEvent("download"), button(name).click()]);
    const { readFile } = await import("node:fs/promises");
    return readFile(await file.path(), "utf8");
  };
  await choices.first().click();
  await expect(article.getByText("Take another look", { exact: true })).toBeVisible();
  await choices.last().click();
  await expect(article.getByText("Supported by the data", { exact: true })).toBeVisible();
  await report.click();
  await expect(
    article.getByRole("heading", { name: /First choices supported.*0 \/ 1/ }),
  ).toBeVisible();
  await article.locator("textarea").first().fill("scratch-secret first");
  await button("Reveal a follow-up question").click();
  await article.locator("textarea").last().fill("scratch-secret follow");
  await button("Rewrite with the evidence").click();
  const revised = article.getByLabel("My revised answer");
  await expect(revised).toBeFocused();
  await revised.fill("scratch-secret revision");
  const answer = await getText("Download this answer and review");
  for (const part of ["first", "follow", "revision"])
    expect(answer).toContain("scratch-secret " + part);
  await button("Try another scenario").click();
  await expect(page).toHaveURL(/#case=reconcile$/);
  await expect(article.locator("section h2").first()).toBeFocused();
  await expect(choices.first()).toHaveAttribute("aria-pressed", "false");
  await choices.first().click();
  await report.click();
  const text = await getText("Download decision report");
  expect(text).toContain("1 / 2");
  expect(text).toContain("First choice · Four new event IDs arrived");
  expect(text).toContain("Best supported choice · Four rows now repeat an ID");
  expect(text).toContain("https://www.deeplearning.ai/specializations/data-engineering?");
  expect(text).toContain("/courses/role-practice/#case=reconcile");
  expect(text).not.toMatch(/scratch-secret|src=ignored|#case=undo/);
  await button("Late data").click();
  await expect(revised).toHaveValue("scratch-secret revision");
  await expect(choices.last()).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
  await expect(article).toHaveAttribute("lang", "ja");
  await expect(choices.last()).toHaveAttribute("aria-pressed", "false");
  await expect(article.locator("textarea")).toHaveCount(1);
  expect(
    await page.evaluate(() => JSON.stringify([history.state, sessionStorage, localStorage])),
  ).not.toContain("scratch-secret");
  await page.reload();
  await expect(article).toHaveAttribute("lang", "en");
  await expect(report).toHaveCount(0);
  await expect(choices.last()).toHaveAttribute("aria-pressed", "false");
  expect(leaks).toEqual([]);
});

test("role interview job lookup pins a requirement privately and only fetches on request", async ({
  page,
}) => {
  test.skip(!catalogEnabled, "Requires public practice pages.");
  await page.setViewportSize({ width: 320, height: 840 });
  const { authoredJob } = await import("../support/authored-job");
  const job = {
    ...authoredJob,
    requirements: [
      { ...authoredJob.requirements[0], text: "Clean SQL joins" },
      { ...authoredJob.requirements[1], text: "Build data pipelines" },
    ],
    sources: [
      { ...authoredJob.sources[0], url: "https://job-boards.greenhouse.io/example/jobs/12345" },
    ],
  };
  const reads: string[] = [];
  let observations = 0;
  const leaks: string[] = [];
  page.on("request", (req) => {
    if ((req.url() + (req.postData() ?? "")).includes("private-marker")) leaks.push(req.url());
  });
  await page.route("**/api/v1/jobs/**", (route) => {
    const url = new URL(route.request().url());
    reads.push(url.pathname + url.search);
    if (url.pathname.endsWith("/availability/"))
      return route.fulfill({
        json: {
          data: {
            status: ["not-listed", "unavailable", "listed"][observations++],
            checkedAt: new Date().toISOString(),
            url: job.sources[0].url,
          },
        },
      });
    if (reads.length === 1) return route.fulfill({ status: 503, json: { error: "unavailable" } });
    return route.fulfill({
      json: {
        data: [job],
        revision: 1,
        nextCursor: null,
        recipe: "lexical-v1",
        appliedFilters: {},
        counts: {},
      },
    });
  });
  await page.goto("/courses/role-practice/");
  const area = page.locator("article[aria-labelledby=practice-title]");
  const trigger = area.getByRole("button", { name: "Find job requirements for this exercise" });
  const input = area.locator("textarea").first();
  await input.fill("private-marker note");
  const panel = page.locator("#practice-job-results");
  expect(reads).toEqual([]);
  await trigger.click();
  await expect(panel.getByRole("alert")).toBeVisible();
  await panel.getByRole("button", { name: "Retry job lookup" }).click();
  await expect(panel.locator("mark")).toHaveText("data pipelines");
  await expect(panel.getByText(/Preferred · Source check date unavailable/)).toBeVisible();
  await expect(panel.getByText("No source verification in the past 7 days.")).toBeVisible();
  const term = panel.getByRole("searchbox");
  await term.fill("private-marker keyword");
  await expect(panel.getByRole("link", { name: /Browse all jobs/ })).toBeVisible();
  await term.fill("sql");
  await expect(panel.locator("mark")).toHaveText("SQL");
  const url = "/roles/" + job.id + "/#requirement-" + job.versionId + "-0";
  await expect(panel.getByRole("link", { name: /Read the requirement/ })).toHaveAttribute(
    "href",
    url,
  );
  await panel.getByRole("button", { name: /Pin to my answer/ }).click();
  await expect(panel).toBeHidden();
  await expect(area.locator("blockquote")).toHaveText("Clean SQL joins");
  await expect(input).toHaveValue("private-marker note");
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    area.getByRole("button", { name: "Download this answer and review" }).click(),
  ]);
  const { readFile } = await import("node:fs/promises");
  const text = await readFile(await file.path(), "utf8");
  expect(text).toContain(url);
  expect(text).toContain("Clean SQL joins");
  expect(text).toContain("private-marker note");
  expect(text).not.toContain("private-marker keyword");
  await area.getByRole("button", { name: /Two totals/ }).click();
  await expect(area.locator("blockquote")).toHaveCount(0);
  await trigger.click();
  await expect(panel.locator("mark")).toHaveText("SQL");
  expect(reads).toEqual(Array(2).fill("/api/v1/jobs/?sort=newest&limit=50"));
  await panel.getByRole("button", { name: /Check the employer/ }).click();
  await expect(panel.getByRole("button", { name: /Pin to my answer/ })).toBeDisabled();
  await panel.getByRole("button", { name: /Check the employer/ }).click();
  await expect(panel.getByText(/Employer posting could not be checked/)).toBeVisible();
  await expect(panel.getByRole("button", { name: /Pin to my answer/ })).toBeDisabled();
  await panel.getByRole("button", { name: /Check the employer/ }).click();
  await expect(panel.getByText(/Posting found at the employer/)).toBeVisible();
  await expect(panel.getByText("No source verification in the past 7 days.")).toHaveCount(0);
  await expect(panel.getByRole("button", { name: /Pin to my answer/ })).toBeEnabled();
  await area.getByRole("button", { name: /Late data/ }).click();
  await expect(input).toHaveValue("private-marker note");
  await expect(area.locator("blockquote")).toHaveText("Clean SQL joins");
  await area.getByRole("button", { name: "Remove from my answer notes" }).click();
  await expect(trigger).toBeFocused();
  await expect(area.locator("blockquote")).toHaveCount(0);
  await expect(input).toHaveValue("private-marker note");
  expect(leaks).toEqual([]);
  expect(
    await page.evaluate(() => JSON.stringify([history.state, localStorage, sessionStorage])),
  ).not.toContain("private-marker");
});

test("role interview progress resumes offline drafts and schedules only public links", async ({
  page,
}) => {
  test.skip(!catalogEnabled, "Requires public practice pages.");
  await page.setViewportSize({ width: 320, height: 840 });
  const leaks: string[] = [];
  page.on("request", (r) => {
    if (
      r.url().includes("deeplearning.ai") ||
      r.url().includes("/api/v1/jobs/") ||
      (r.url() + (r.postData() ?? "")).includes("private-return")
    )
      leaks.push(r.url());
  });
  await page.goto("/courses/role-practice/?source=ignored#case=late-events");
  const area = page.locator("article[aria-labelledby=practice-title]");
  const button = (name: string) => area.getByRole("button", { name, exact: true });
  const toggle = area.locator('[aria-controls="return-tools"]');
  const input = area.locator("input[type=file]");
  const answer = area.locator("textarea").first();
  const opts = area.locator('[aria-labelledby="practice-scenario"] button');
  await toggle.click();
  await expect(button("Save progress (JSON)")).toBeDisabled();
  await opts.first().click();
  await opts.last().click();
  await answer.fill("private-return first");
  await button("Reveal a follow-up question").click();
  await area.locator("textarea").last().fill("private-return follow");
  await area.getByRole("checkbox").first().check();
  await button("Rewrite with the evidence").click();
  await area.getByLabel("My revised answer").fill("private-return revision");
  await area.getByRole("button", { name: /Two totals/ }).click();
  await answer.fill("private-return second");
  const { readFile } = await import("node:fs/promises");
  const [saved] = await Promise.all([
    page.waitForEvent("download"),
    button("Save progress (JSON)").click(),
  ]);
  const file = {
    name: "progress.json",
    mimeType: "application/json",
    buffer: await readFile(await saved.path()),
  };
  expect(JSON.parse(file.buffer.toString()).entries).toHaveLength(2);
  await page.reload();
  await toggle.click();
  await input.setInputFiles({ ...file, buffer: Buffer.from("{}") });
  await expect(area.getByText(/Nothing was imported/)).toBeVisible();
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    button("Open a progress file on this device").click(),
  ]);
  await chooser.setFiles(file);
  await expect(area.getByText(/2 to import/)).toBeVisible();
  await expect(answer).toHaveValue("");
  await answer.fill("changed after preview");
  await expect(area.getByText(/1 to import/)).toBeVisible();
  await button("Resume these questions").click();
  await expect(answer).toHaveValue("private-return first");
  await expect(area.getByRole("checkbox").first()).toBeChecked();
  await expect(area.getByLabel("My revised answer")).toHaveValue("private-return revision");
  await expect(opts.last()).toHaveAttribute("aria-pressed", "true");
  await area.getByRole("button", { name: /Two totals/ }).click();
  await expect(answer).toHaveValue("changed after preview");
  const time = area.locator("input[type=datetime-local]");
  await time.fill("2020-01-01T14:00");
  await button("Download practice session (ICS)").click();
  await expect(area.getByRole("alert")).toBeVisible();
  await time.fill("2099-02-08T14:00");
  const [event] = await Promise.all([
    page.waitForEvent("download"),
    button("Download practice session (ICS)").click(),
  ]);
  const ics = (await readFile(await event.path(), "utf8")).replace(/\r\n /g, "");
  expect(ics).toContain("DURATION:PT25M");
  expect(ics).toContain("CLASS:PRIVATE");
  expect(ics).toContain("https://rolefoundry.vercel.app/courses/role-practice/#case=late-events");
  expect(ics).toContain("https://www.deeplearning.ai/specializations/data-engineering?");
  expect(ics).not.toMatch(/private-return|changed after|source=ignored|#case=reconcile/);
  await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
  await expect(area).toHaveAttribute("lang", "ja");
  await toggle.click();
  await input.setInputFiles(file);
  await expect(area.getByText(/ファイルの言語は en/)).toBeVisible();
  await expect(answer).toHaveValue("");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(
    await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, history.state])),
  ).not.toContain("private-return");
  expect(leaks).toEqual([]);
});

test("previews a challenge without sharing a choice or private draft and respects share cancellation", async ({
  page,
}) => {
  test.skip(!catalogEnabled, "Requires public practice pages.");
  await page.setViewportSize({ width: 320, height: 840 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", {
      value: async (data: ShareData) => {
        sessionStorage.setItem("invitation", JSON.stringify(data));
        throw new DOMException("Cancelled", "AbortError");
      },
    });
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) => {
          if (sessionStorage.getItem("denied")) throw Error("denied");
          sessionStorage.setItem("copied", text);
        },
      },
    });
  });
  await page.goto("/courses/role-practice/?q=personal#case=late-events");
  const article = page.locator('article[aria-labelledby="practice-title"]');
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    "https://rolefoundry.vercel.app/role-practice/en.jpg",
  );
  const invite = article.getByText("Challenge a friend with this question", { exact: true });
  await expect(invite).toHaveCount(0);
  await article.locator("textarea").first().fill("private draft");
  await article.locator('[aria-labelledby="practice-scenario"] button').first().click();
  await invite.click();
  const field = article.getByLabel("Challenge preview");
  const preview = await field.inputValue();
  expect(preview).toContain("104");
  expect(preview).toContain("1. Four new event IDs arrived\n2. Four rows now repeat an ID");
  expect(preview).not.toMatch(
    /personal|private draft|Take another look|first choice|104 rows minus/i,
  );
  await article.getByRole("button", { name: "Share challenge", exact: true }).click();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem("invitation"))).toBeTruthy();
  const { text, url } = await page.evaluate(() =>
    JSON.parse(sessionStorage.getItem("invitation")!),
  );
  expect(url).toBe(
    "https://rolefoundry.vercel.app/courses/role-practice/?utm_source=rolefoundry_share&utm_medium=referral&utm_campaign=role_practice#case=late-events",
  );
  expect(text + "\n\n" + url).toBe(preview);
  const copy = article.getByRole("button", { name: "Copy question and choices" });
  await expect(copy).toBeEnabled();
  expect(await page.evaluate(() => sessionStorage.getItem("copied"))).toBeNull();
  await copy.click();
  await expect(article.getByText("Question and choices copied.")).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("copied"))).toBe(preview);
  await page.evaluate(() => sessionStorage.setItem("denied", "1"));
  await copy.click();
  await expect(article.getByText("Select and copy the challenge preview above.")).toBeVisible();
  await expect(field).toHaveValue(preview);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("looks beyond the first practice results, preserves notes, and saves only a public job", async ({
  page,
}) => {
  test.skip(!catalogEnabled, "Requires public practice pages.");
  await page.setViewportSize({ width: 320, height: 850 });
  const { authoredJob } = await import("../support/authored-job");
  const match = {
    ...authoredJob,
    id: "00000000-0000-4000-8000-0000000000b2",
    versionId: "00000000-0000-4000-8000-0000000000b3",
    company: "Other Company",
    requirements: [
      { ...authoredJob.requirements[0], text: "Maintain data pipelines with private-filter tools" },
    ],
  };
  const requests: string[] = [];
  const leaks: string[] = [];
  page.on("request", (req) => {
    if (/private-filter|draft-secret/.test(req.url() + (req.postData() ?? "")))
      leaks.push(req.url());
  });
  await page.route("**/api/v1/jobs/**", (route) => {
    const url = new URL(route.request().url());
    const cursor = url.searchParams.get("cursor");
    requests.push(url.search);
    if (requests.length === 2) return route.fulfill({ status: 503, json: { error: "temporary" } });
    return route.fulfill({
      json: {
        data: cursor === "two" ? [authoredJob, match] : [authoredJob],
        nextCursor: cursor === "two" ? "three" : "two",
        revision: requests.length >= 4 ? 2 : 1,
        recipe: "lexical-v1",
        appliedFilters: {},
        counts: {},
      },
    });
  });
  await page.goto("/courses/role-practice/");
  const area = page.locator("article[aria-labelledby=practice-title]");
  const panel = page.locator("#practice-job-results");
  const trigger = area.getByRole("button", { name: "Find job requirements for this exercise" });
  const note = area.locator("textarea").first();
  await note.fill("draft-secret");
  expect(requests).toEqual([]);
  await trigger.click();
  await expect(panel.getByText(/No matches yet/)).toBeVisible();
  const input = panel.getByRole("searchbox");
  await input.fill("private-filter");
  const more = panel.getByRole("button", { name: "Search the next 50 postings" });
  await more.click();
  await expect(panel.getByRole("alert")).toContainText("Could not load the next postings");
  await more.click();
  await expect(panel.locator("mark")).toHaveText("private-filter");
  await expect(panel.getByText("Postings searched · 2")).toBeVisible();
  await expect(input).toHaveValue("private-filter");
  await panel.getByRole("button", { name: /Pin to my answer/ }).click();
  const save = area.getByRole("button", { name: "Save in this browser" });
  const list = area.getByRole("link", { name: /View browser list/ });
  await save.click();
  await expect(list).toHaveAttribute("href", "/jobs/#browser-roles");
  await expect(list).toHaveAttribute("target", "_blank");
  const { id, versionId, company, title } = match;
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem("rolefoundry:browser-roles:v1")!)),
  ).toEqual([{ id, versionId, company, title }]);
  await expect(note).toHaveValue("draft-secret");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await trigger.click();
  await more.click();
  await expect(panel.getByRole("alert")).toContainText("The catalog changed");
  await expect(panel.locator("mark")).toHaveText("private-filter");
  await expect(more).toHaveCount(0);
  await panel.getByRole("button", { name: "Refresh postings" }).click();
  await expect(panel.getByText("Postings searched · 1")).toBeVisible();
  await trigger.click();
  await expect(area.getByText(/This saved requirement is outside/)).toBeVisible();
  await expect(area.getByRole("button", { name: "Remove from this browser" })).toHaveCount(0);
  await expect(note).toHaveValue("draft-secret");
  await expect(area.locator("blockquote")).toHaveText(match.requirements[0].text);
  const first = "?sort=newest&limit=50";
  expect(requests).toEqual([
    first,
    first + "&cursor=two",
    first + "&cursor=two",
    first + "&cursor=three",
    first,
  ]);
  expect(leaks).toEqual([]);
});

test("revisits missed decisions first with new evidence while keeping the original score", async ({
  page,
}) => {
  test.skip(!catalogEnabled, "Requires public practice pages.");
  await page.setViewportSize({ width: 320, height: 850 });
  const disclosed: string[] = [];
  page.on("request", (req) => {
    const url = new URL(req.url());
    if (
      url.hostname.endsWith("deeplearning.ai") ||
      url.pathname.includes("/interviews/") ||
      url.pathname.startsWith("/api/v1/jobs/") ||
      (url.href + (req.postData() ?? "")).includes("private-revision")
    )
      disclosed.push(req.url());
  });
  await page.goto("/courses/role-practice/?q=secret#case=late-events");
  const area = page.locator("article[aria-labelledby=practice-title]");
  const first = area.locator('[aria-labelledby="practice-scenario"] button');
  const review = area.getByText("View decision report", { exact: true });
  const group = area.locator('[aria-labelledby="review-scenario"]');
  const menu = area.getByLabel("Choose a topic to revisit");
  const exercise = area.locator("details:has(#review-scenario)");
  const course = exercise.locator('a[href*="deeplearning.ai"]');
  await first.last().click();
  await area.getByRole("button", { name: "AI operations interviews" }).click();
  await area.getByRole("button", { name: /Support tickets/ }).click();
  await area.locator("textarea").first().fill("private-revision");
  await first.last().click();
  await review.click();
  await expect(menu).toHaveValue("support");
  await expect(
    exercise.getByRole("heading", { name: /First choices supported.*1 \/ 2/ }),
  ).toBeVisible();
  await expect(course).toHaveAttribute(
    "href",
    /event-driven-agentic-document-workflows\?utm_source=rolefoundry&utm_medium=referral&utm_campaign=role_practice$/,
  );
  await expect(course).toHaveAttribute("rel", "noopener noreferrer");
  await group.getByRole("button").first().click();
  await expect(exercise.getByText("Recheck the evidence in the new scenario.")).toBeVisible();
  await group.getByRole("button").last().click();
  await expect(exercise.getByText("This choice fits the new facts.")).toBeVisible();
  await menu.selectOption("late-events");
  await expect(course).toHaveAttribute(
    "href",
    /specializations\/data-engineering\?utm_source=rolefoundry/,
  );
  await group.getByRole("button", { name: "63 distinct IDs" }).click();
  await menu.selectOption("support");
  await expect(group.getByRole("button").last()).toHaveAttribute("aria-pressed", "true");
  await expect(first.last()).toHaveAttribute("aria-pressed", "true");
  await expect(
    exercise.getByRole("heading", { name: /First choices supported.*1 \/ 2/ }),
  ).toBeVisible();
  const sample = exercise.getByRole("link", { name: /View sample feedback/ });
  await expect(sample).toHaveAttribute("href", "/interviews/sample/");
  await expect(sample).toHaveAttribute("target", "_blank");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    exercise.getByRole("button", { name: "Download decision report" }).click(),
  ]);
  const { readFile } = await import("node:fs/promises");
  const text = await readFile(await download.path(), "utf8");
  expect(text).toContain("New scenario · latest choice · 63 distinct IDs");
  expect(text).toContain("New scenario · latest choice · It fell from 10% to 5%");
  expect(text).not.toMatch(/private-revision|secret/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await area.locator('[aria-controls="return-tools"]').click();
  const [saved] = await Promise.all([
    page.waitForEvent("download"),
    area.getByRole("button", { name: "Save progress (JSON)" }).click(),
  ]);
  const buffer = await readFile(await saved.path());
  expect(
    JSON.parse(buffer.toString()).entries.map((e: { reviewChoice: number }) => e.reviewChoice),
  ).toEqual([0, 1]);
  await page.reload();
  await area.locator('[aria-controls="return-tools"]').click();
  await area
    .locator('input[type="file"]')
    .setInputFiles({ buffer, name: "progress.json", mimeType: "application/json" });
  await area.getByRole("button", { name: "Resume these questions" }).click();
  await review.click();
  await expect(menu).toHaveValue("support");
  await expect(group.getByRole("button").last()).toHaveAttribute("aria-pressed", "true");
  await expect(area.locator("textarea").first()).toHaveValue("private-revision");
  expect(disclosed).toEqual([]);
});

test("opens feedback in the language of a shared exercise without transferring answers", async ({
  page,
}) => {
  test.skip(!catalogEnabled, "Requires public practice pages.");
  await page.goto("/courses/role-practice/zh-tw/?q=discard#case=formats");
  const area = page.locator('article[aria-labelledby="practice-title"]');
  await expect(
    area.locator("button[aria-pressed=true]").filter({ hasText: "Lalamove" }),
  ).toBeVisible();
  const draft = area.locator("textarea").first();
  await draft.fill("private edit");
  await area.locator('[aria-labelledby="practice-scenario"] button').last().click();
  await area.getByText("查看情境判斷報告", { exact: true }).click();
  const link = area.getByRole("link", { name: /查看回饋範例/ });
  await expect(link).toHaveAttribute("href", "/interviews/sample/zh-tw/");
  const [tab] = await Promise.all([page.waitForEvent("popup"), link.click()]);
  await expect(tab.locator("html")).toHaveAttribute("lang", "zh-TW");
  await expect(tab.locator("main h1")).toHaveText("面試回饋範例");
  await expect(tab).toHaveURL(/\/interviews\/sample\/zh-tw\/$/);
  expect(await tab.evaluate(() => localStorage.getItem("rolefoundry.locale.v1"))).toBeNull();
  await tab.close();
  await expect(draft).toHaveValue("private edit");
});

test("decision report finds distinct practiced topics in recent jobs without sending choices or notes", async ({
  page,
}) => {
  test.skip(!catalogEnabled, "Requires public practice pages.");
  await page.setViewportSize({ width: 320, height: 844 });
  const { authoredJob } = await import("../support/authored-job");
  const job = {
    ...authoredJob,
    requirements: [
      { ...authoredJob.requirements[0], text: "Design data pipelines" },
      { ...authoredJob.requirements[1], text: "Monitor SQL queries" },
    ],
    sources: [{ ...authoredJob.sources[0], lastValidatedAt: new Date().toISOString() }],
  };
  const reads: string[] = [];
  const leaks: string[] = [];
  page.on("request", (r) => {
    if ((r.url() + (r.postData() ?? "")).includes("private-marker")) leaks.push(r.url());
  });
  await page.route("**/api/v1/jobs/**", (route) => {
    const request = route.request();
    reads.push(request.method() + " " + new URL(request.url()).search);
    return route.fulfill({
      json: {
        data: [
          job,
          {
            ...job,
            id: crypto.randomUUID(),
            versionId: crypto.randomUUID(),
            sources: authoredJob.sources,
          },
        ],
        nextCursor: null,
        revision: 1,
        recipe: "lexical-v1",
        appliedFilters: {},
        counts: {},
      },
    });
  });
  await page.goto("/courses/role-practice/#case=late-events");
  const area = page.locator("article[aria-labelledby=practice-title]");
  const choices = area.locator('[aria-labelledby="practice-scenario"] button');
  const toggle = area.locator('[aria-controls="practice-topic-results"]');
  await choices.first().click();
  await expect(toggle).toHaveText("Find jobs for this topic and see what to practice next");
  await area.getByRole("button", { name: "Try another scenario" }).click();
  await choices.last().click();
  await area.locator("textarea").first().fill("private-marker");
  await area.getByText("View decision report", { exact: true }).click();
  expect(reads).toEqual([]);
  await toggle.click();
  const panel = area.locator("#practice-topic-results");
  await expect(panel.locator("details")).toHaveCount(1);
  await panel.locator("summary").click();
  await expect(panel.locator("mark")).toHaveText(["data pipelines", "SQL"]);
  await expect(panel.locator('a[href^="/roles/"]').last()).toHaveAttribute(
    "href",
    "/roles/" + job.id + "/#requirement-" + job.versionId + "-1",
  );
  await expect(panel.locator('a[href^="/warmup/"]').first()).toHaveAttribute(
    "href",
    "/warmup/?job=" + job.id + "&version=" + job.versionId + "&requirement=0#practice-en",
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await panel.getByRole("button", { name: "Save in this browser", exact: true }).click();
  await expect(panel.getByText("Saved in this browser.", { exact: true })).toBeVisible();
  await area.locator('[aria-controls="practice-job-results"]').click();
  await expect(area.locator("#practice-job-results mark").first()).toHaveText("SQL");
  expect(reads).toEqual(["GET ?sort=newest&limit=50"]);
  expect(leaks).toEqual([]);
  expect(
    await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, history.state])),
  ).not.toContain("private-marker");
  await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
  await expect(area).toHaveAttribute("lang", "ja");
  await expect(toggle).toHaveCount(0);
});

test("decision report turns a single-topic match into a pinned next question without losing notes", async ({
  page,
}) => {
  test.skip(!catalogEnabled, "Requires public practice pages.");
  await page.setViewportSize({ width: 320, height: 860 });
  const { authoredJob } = await import("../support/authored-job");
  const job = {
    ...authoredJob,
    requirements: [
      { ...authoredJob.requirements[0], text: "Improve UX research" },
      { ...authoredJob.requirements[1], text: "Build AI agents" },
    ],
    sources: [{ ...authoredJob.sources[0], lastValidatedAt: new Date().toISOString() }],
  };
  const reads: string[] = [];
  await page.route("**/api/v1/jobs/**", (route) => {
    reads.push(route.request().url());
    return route.fulfill({
      json: {
        data: [job],
        revision: 1,
        nextCursor: null,
        recipe: "lexical-v1",
        appliedFilters: {},
        counts: {},
      },
    });
  });
  await page.goto("/courses/role-practice/#case=undo");
  const area = page.locator("article[aria-labelledby=practice-title]");
  const note = area.locator("textarea").first();
  const choices = area.locator('[aria-labelledby="practice-scenario"] button');
  const panel = area.locator("#practice-topic-results");
  const open = async () => {
    await area.getByText("View decision report", { exact: true }).click();
    await area.locator('[aria-controls="practice-topic-results"]').click();
    await panel.locator("summary").first().click();
  };
  await expect(area.getByRole("button", { name: /Undo an AI edit/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await note.fill("private-marker");
  await choices.first().click();
  await open();
  await expect(panel.getByText("One practiced topic per job")).toBeVisible();
  await expect(panel.locator("mark")).toHaveText(["UX", "AI agents"]);
  await area.getByRole("button", { name: "Try another scenario" }).click();
  await choices.first().click();
  await open();
  await expect(panel.getByText(/^No job here matches two/)).toBeVisible();
  await panel.getByRole("button", { name: "Pin this requirement and try Support tickets" }).click();
  await expect(page).toHaveURL(/#case=support$/);
  await expect(area.locator("section h2").first()).toBeFocused();
  await expect(area.getByText("Build AI agents", { exact: true })).toBeVisible();
  await note.fill("second marker");
  const design = area.getByRole("button", { name: "AI design interviews", exact: true });
  await design.click();
  await expect(note).toHaveValue("private-marker");
  await open();
  await panel.getByRole("button", { name: "Keep my pinned notes and try Support tickets" }).click();
  await expect(note).toHaveValue("second marker");
  await choices.last().click();
  await open();
  await expect(
    panel.getByText("Two or more practiced topics in separate requirements"),
  ).toBeVisible();
  await expect(panel.locator('a[href^="/warmup/"]')).toHaveCount(2);
  await expect(panel.getByText("Another requirement in this job")).toHaveCount(0);
  expect(reads).toHaveLength(1);
  expect(reads[0]).toMatch(/\/jobs\/\?sort=newest&limit=50$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("reveals a local Python replay and lets the candidate download runnable tests", async ({
  page,
}) => {
  test.skip(!catalogEnabled, "Needs public challenge routes.");
  await page.setViewportSize({ width: 320, height: 850 });
  await page.goto("/courses/challenges/python-retries/");
  const article = page.locator('article[aria-labelledby="challenge-title"]');
  await expect(article.locator('a[aria-current="page"]')).toHaveText("Python");
  const trace = article.getByRole("table");
  await expect(trace).toHaveCount(0);
  await article.getByRole("button", { name: "if key not in seen:" }).click();
  await expect(article.getByText("Strong choice")).toBeVisible();
  const totals = trace.locator("tbody td:last-child");
  await expect(totals).toHaveText(["13", "4"]);
  await article.getByRole("button", { name: "2 · B=4" }).click();
  await expect(totals).toHaveText(["4", "4"]);
  await article.getByRole("button", { name: "1 · A=0" }).click();
  await expect(totals).toHaveText(["0", "0"]);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    article.getByText("Download the Python example and tests").click(),
  ]);
  expect(download.suggestedFilename()).toBe("rolefoundry-python-retries.py");
  expect(await download.failure()).toBeNull();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("uses the public question's language in the Python trace on first answer", async ({ page }) => {
  test.skip(!catalogEnabled, "Needs public challenge routes.");
  await page.goto("/courses/challenges/python-retries/zh-tw/");
  await page.getByRole("button", { name: "if key not in seen:" }).click();
  await expect(page.locator("#retry-title")).toHaveText("逐筆比較兩種判斷");
  await expect(page.getByRole("columnheader", { name: "總和" })).toBeVisible();
});
