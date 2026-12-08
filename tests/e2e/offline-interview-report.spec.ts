import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { sessionSchema } from "../../src/modules/interview/model";
import { offlineLessonReportFixture, offlineReportFixture } from "../support/offline-report";
test.skip(
  process.env.ROLEFOUNDRY_IDENTITY_ENABLED !== "true",
  "Connected UI with local fixture transports only.",
);
test.use({ reducedMotion: "reduce" });
const ownerA = "00000000-0000-4000-8000-0000000000a1",
  ownerB = "00000000-0000-4000-8000-0000000000b2";
test("exports the freshly read saved report in a constant text file with localized labels and no write", async ({
  page,
}) => {
  const session = offlineLessonReportFixture(),
    writes: string[] = [],
    downloads: string[] = [],
    detailReads: string[] = [];
  page.on("download", (d) => downloads.push(d.suggestedFilename()));
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().method() !== "GET") writes.push(path);
    if (path.replace(/\/$/, "") === "/api/v1/interviews")
      return route.fulfill({
        json: {
          data: { ownerId: ownerA, sessions: [session], reportEnabled: false, recipients: [] },
        },
      });
    if (path.includes(session.id)) {
      detailReads.push(path);
      const fresh = offlineLessonReportFixture();
      fresh.report!.feedback.reviews[0].strength =
        "Fresh stored feedback, not cached page content.";
      return route.fulfill({ json: { data: fresh } });
    }
    await route.fulfill({
      status: 401,
      json: { error: { code: "RF_UNAUTHORIZED", message: "Sign in to continue." } },
    });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/interviews/?session=" + session.id);
  await expect(
    page.getByRole("heading", { name: "Your practice report", exact: true }),
  ).toBeVisible();
  expect(downloads).toEqual([]);
  for (const [language, label, heading, lesson, forum, themes] of [
    [
      "EN English",
      "Download practice report (TXT)",
      "Your practice report",
      "Recommended lesson",
      "DeepLearning.AI course Q&A",
      ["Light theme", "Dark theme"],
    ],
    [
      "中文 繁體中文",
      "下載練習報告（TXT）",
      "你的練習報告",
      "推薦章節",
      "DeepLearning.AI 課程問答",
      ["淺色主題", "深色主題"],
    ],
    [
      "日本語 日本語",
      "練習レポートをダウンロード（TXT）",
      "練習レポート",
      "おすすめのレッスン",
      "DeepLearning.AI コース Q&A",
      ["ライトテーマ", "ダークテーマ"],
    ],
  ] as const) {
    await page.getByRole("button", { name: language, exact: true }).click();
    const button = page.getByRole("button", { name: label, exact: true });
    await expect(button).toBeEnabled();
    const waiting = page.waitForEvent("download");
    await button.click();
    const download = await waiting;
    const text = await readFile((await download.path())!, "utf8");
    expect(download.suggestedFilename()).toBe("rolefoundry-interview-report.txt");
    expect(text).toContain(heading);
    expect(text).toContain("Fresh stored feedback, not cached page content.");
    expect(text).toContain(session.report!.feedback.reviews[0].quote);
    expect(text).toContain(`${lesson} · Adding structure to your evaluations`);
    expect(text).toContain(
      `${forum}\nhttps://community.deeplearning.ai/c/short-course-q-a/evaluating-ai-agents/504`,
    );
    expect(text).not.toContain("Full answer stays private.");
    expect(text).not.toContain(session.practice["0"].evidenceUrl);
    for (const theme of themes) {
      await page.getByRole("button", { name: theme, exact: true }).click();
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
    }
  }
  await page
    .locator(".interview-report")
    .screenshot({ path: test.info().outputPath("offline-report-mobile-ja-dark.png") });
  expect(detailReads).toHaveLength(3);
  expect(writes).toEqual([]);
  expect(downloads).toHaveLength(3);
});
test("shows a saved study allocation and exports it with its reviewed course link", async ({
  page,
}) => {
  const session = offlineReportFixture();
  const course = session.report!.courses[0];
  course.fit = { difficulty: "Intermediate", durationBasis: "official" };
  session.report!.plan[0].courseId = course.id;
  session.report!.plan[0].studyMinutes = 12;
  await page.route("**/api/v1/interviews**", (route) => {
    const detail = new URL(route.request().url()).pathname.includes(session.id);
    return route.fulfill({
      json: {
        data: detail
          ? session
          : { ownerId: ownerA, sessions: [session], reportEnabled: false, recipients: [] },
      },
    });
  });
  await page.goto("/interviews/?session=" + session.id);
  const task = page.locator(".interview-plan");
  await expect(task.getByText("Study 12 min · Practice 18 min", { exact: false })).toBeVisible();
  await expect(task.getByRole("link", { name: course.title })).toHaveAttribute("href", course.url);
  await expect(page.getByText("Full course: 60 minutes", { exact: true })).toBeVisible();
  const waiting = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download practice report (TXT)", exact: true }).click();
  const text = await readFile((await (await waiting).path())!, "utf8");
  expect(text).toContain("Study 12 min · Practice 18 min");
  expect(text).toContain(`${course.title} · ${course.url}`);
  expect(text).not.toContain(session.practice["0"].evidenceUrl);
});

test("shows and exports practice when the course lookup is unavailable", async ({ page }) => {
  const session = offlineReportFixture();
  session.report!.courseCoverage = "unavailable";
  session.report!.courses = [];
  await page.route("**/api/v1/interviews**", (route) => {
    const detail = new URL(route.request().url()).pathname.includes(session.id);
    return route.fulfill({
      json: {
        data: detail
          ? session
          : { ownerId: ownerA, sessions: [session], reportEnabled: false, recipients: [] },
      },
    });
  });
  await page.goto("/interviews/?session=" + session.id);
  const unavailable =
    "The course catalog could not be checked. Your practice tasks are still available.";
  await expect(page.getByText(unavailable, { exact: true })).toBeVisible();
  const nextPractice = page.getByRole("region", { name: "Next practice", exact: true });
  const task = page.getByRole("article", { name: "Practice with one concrete failure case." });
  await expect(nextPractice.getByRole("heading", { name: "Review the course" })).toHaveCount(0);
  await expect(nextPractice.getByRole("link", { name: "Draft a portfolio reference" })).toHaveCount(
    0,
  );
  await expect(task).toHaveClass("interview-plan");
  await nextPractice.getByRole("button", { name: "Open next practice", exact: true }).click();
  await expect(task).toBeFocused();
  const waiting = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download practice report (TXT)", exact: true }).click();
  const text = await readFile((await (await waiting).path())!, "utf8");
  expect(text).toContain(unavailable);
  expect(text).toContain("Practice with one concrete failure case.");
  expect(text).not.toContain("No matching published DeepLearning.AI resource");
});

test("links the next RAG practice to its feedback, course, and focused retake", async ({
  page,
}) => {
  const source = offlineReportFixture();
  const { report } = source;
  const course = report!.courses[0];
  Object.assign(course, {
    title: "Building and Evaluating Advanced RAG",
    url: "https://www.deeplearning.ai/courses/building-evaluating-advanced-rag/",
    skill: "rag",
  });
  Object.assign(report!.plan[0], {
    answerRef: "retrieval-followup",
    courseId: course.id,
    studyMinutes: 15,
    lesson: "advanced-rag-pipeline",
  });
  const prompt = "How would you show a reranker improved retrieval?";
  const followup = "Which failure would you keep in your evaluation set?";
  const improvement = "Show a comparable baseline before changing the retriever.";
  const quote = "I changed the ranking order.";
  Object.assign(report!.feedback.reviews[0], {
    answerRef: "retrieval-followup",
    improvement,
    quote,
  });
  source.answers = { "retrieval-followup": quote };
  source.custom_questions.retrieval = { prompt, hint: "", quote: "" };
  source.coaching.retrieval = { prompt: followup, hint: "", quote: "" };

  const session = sessionSchema.parse(source);
  const retake = sessionSchema.parse({
    ...session,
    id: "00000000-0000-4000-8000-000000000007",
    state: "active",
    retake_of: session.id,
    retake_mode: "same",
    report: null,
    answers: {},
    practice: {},
    coaching: {},
  });
  let created = false;
  await page.route("**/api/v1/interviews**", (route) => {
    const request = route.request();
    if (request.method() === "POST") {
      expect(request.postDataJSON()).toMatchObject({ retakeOf: session.id, retakeMode: "same" });
      created = true;
      return route.fulfill({ json: { data: retake } });
    }
    return route.fulfill({
      json: {
        data: new URL(request.url()).pathname.includes(session.id)
          ? session
          : {
              ownerId: ownerA,
              sessions: created ? [session, retake] : [session],
              reportEnabled: false,
              recipients: [],
            },
      },
    });
  });
  await page.goto("/interviews/?session=" + session.id);
  const card = page.getByRole("region", { name: "Next practice", exact: true });
  await expect(card.getByText(improvement, { exact: true })).toBeVisible();
  await expect(card.getByText("Study 15 min · Practice 15 min", { exact: false })).toBeVisible();
  await expect(
    card.getByRole("link", { name: /Building and Evaluating Advanced RAG/ }),
  ).toHaveAttribute("href", course.url);
  await expect(card.getByText("Advanced RAG Pipeline", { exact: true })).toBeVisible();
  await expect(card.getByRole("heading", { name: "Review the course" })).toBeVisible();
  await expect(card.getByRole("heading", { name: "Apply it in practice" })).toBeVisible();
  await expect(card.getByRole("heading", { name: "Rehearse this answer" })).toBeVisible();
  await expect(card.getByRole("link", { name: "Draft a portfolio reference" })).toHaveAttribute(
    "href",
    `/skills/?practiceSession=${session.id}&practiceTask=0#capability-evidence`,
  );
  await expect(card.getByText(session.practice["0"].evidenceUrl)).toHaveCount(0);
  await expect(card.getByText(quote, { exact: true })).toHaveCount(0);
  await card.getByText("Interview question for this practice", { exact: true }).click();
  await expect(card.getByText(followup, { exact: true })).toBeVisible();
  if (process.env.ROLEFOUNDRY_CATALOG_ENABLED === "true") {
    await expect(card.getByRole("link", { name: /Build a RAG portfolio project/ })).toHaveAttribute(
      "href",
      new RegExp(session.id),
    );
  }
  await card
    .getByRole("button", { name: "Repeat the original core question", exact: true })
    .click();
  await expect(page).toHaveURL(new RegExp(`session=${retake.id}&focus=retrieval`));
  await expect(page.getByRole("heading", { name: prompt, exact: true })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Your answer", exact: true })).toHaveValue("");
});

for (const status of [401, 404])
  test(`does not download cached report after the source read returns ${status}`, async ({
    page,
  }) => {
    let denied = false;
    const session = offlineReportFixture(),
      downloads: string[] = [];
    page.on("download", () => downloads.push("unexpected"));
    await page.route("**/api/v1/**", async (route) => {
      const path = new URL(route.request().url()).pathname.replace(/\/$/, "");
      const listing = path === "/api/v1/interviews";
      if (!listing) denied = true;
      await route.fulfill(
        listing && !(denied && status === 401)
          ? {
              json: {
                data: {
                  ownerId: ownerA,
                  sessions: denied ? [] : [session],
                  reportEnabled: false,
                  recipients: [],
                },
              },
            }
          : {
              status,
              json: {
                error: {
                  code: status === 401 ? "RF_UNAUTHORIZED" : "RF_NOT_FOUND",
                  message: "Sign in to continue.",
                },
              },
            },
      );
    });
    await page.goto("/interviews/?session=" + session.id);
    const button = page.getByRole("button", {
      name: "Download practice report (TXT)",
      exact: true,
    });
    await button.click();
    await expect(button).toHaveCount(0);
    expect(downloads).toEqual([]);
  });
test("a delayed report read cannot download after a new verified owner replaces the page", async ({
  page,
}) => {
  const session = offlineReportFixture(),
    downloads: string[] = [];
  let currentOwner = ownerA,
    release: () => void = () => {},
    captured = false;
  const gate = new Promise<void>((r) => {
    release = r;
  });
  page.on("download", () => downloads.push("unexpected"));
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/\/$/, "");
    if (path === "/api/v1/interviews")
      return route.fulfill({
        json: {
          data: {
            ownerId: currentOwner,
            sessions: currentOwner === ownerA ? [session] : [],
            reportEnabled: false,
            recipients: [],
          },
        },
      });
    if (path.includes(session.id)) {
      captured = true;
      await gate;
      await route.fulfill({ json: { data: session } }).catch(() => {});
      return;
    }
    await route.fulfill({
      status: 401,
      json: { error: { code: "RF_UNAUTHORIZED", message: "Sign in to continue." } },
    });
  });
  await page.goto("/interviews/?session=" + session.id);
  const button = page.getByRole("button", { name: "Download practice report (TXT)", exact: true });
  await button.click();
  await expect.poll(() => captured).toBe(true);
  currentOwner = ownerB;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(button).toHaveCount(0);
  release();
  await expect(
    page.getByRole("heading", { name: "Your practice report", exact: true }),
  ).toHaveCount(0);
  expect(downloads).toEqual([]);
});
