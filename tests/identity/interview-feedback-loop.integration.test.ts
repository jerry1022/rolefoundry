import { readFile } from "node:fs/promises";
import { beforeAll, afterAll, it, expect } from "vitest";
import { chromium, expect as webExpect } from "@playwright/test";
import { LocalFixtures, type LocalMember } from "../support/local-fixtures";
import {
  interviewFeedbackRecord,
  feedbackPracticeResult,
  feedbackPageSchema,
} from "../../src/modules/outcomes/feedback";
import { sessionSchema, type InterviewSession } from "../../src/modules/interview/model";
import { sessionQuestions } from "../../src/modules/interview/questions";
import { courseSchema } from "../../src/modules/learning/model";
let stack: LocalFixtures,
  owner: LocalMember,
  other: LocalMember,
  recordId: string,
  sessionId: string;
const source = {
  title: "Authored feedback role",
  company: "Synthetic employer",
  question: "Which failure cases would you measure before releasing this AI change?",
  originalAnswer: "Private original answer, recorded in an authored fixture.",
  feedback: "Private interviewer-note fixture, not an actual employer statement.",
  interviewDate: "2026-12-03",
  origin: "practice",
};
const key = crypto.randomUUID();
beforeAll(async () => {
  stack = await LocalFixtures.open();
  owner = await stack.member();
  other = await stack.member();
});
afterAll(async () => {
  await stack?.close();
});
async function practice(id = recordId, user = owner, requestKey = crypto.randomUUID()) {
  return stack.request(
    `outcomes/feedback/${id}/practice`,
    user,
    "POST",
    { expectedRevision: 1, questionId: "evaluation", locale: "en", level: "mid", weeklyHours: 1 },
    { "Idempotency-Key": requestKey },
  );
}
it("stores immutable owner-reported source notes and isolates editable reflections", async () => {
  expect((await stack.request("outcomes/feedback")).status).toBe(401);
  const create = await stack.request("outcomes/feedback", owner, "POST", source, {
    "Idempotency-Key": key,
  });
  expect(create.status).toBe(201);
  const record = interviewFeedbackRecord.parse((await create.json()).data);
  recordId = record.id;
  expect(record.origin).toBe("practice");
  const repeated = await stack.request("outcomes/feedback", owner, "POST", source, {
    "Idempotency-Key": key,
  });
  expect((await repeated.json()).data.id).toBe(recordId);
  expect(
    (
      await stack.request(
        "outcomes/feedback",
        owner,
        "POST",
        { ...source, question: "A changed question" },
        { "Idempotency-Key": key },
      )
    ).status,
  ).toBe(409);
  const otherList = await stack.request("outcomes/feedback", other);
  expect((await otherList.json()).data.data).toEqual([]);
  const edit = {
    expectedRevision: 1,
    reflection: "Own reflection",
    nextAnswer: "A revised draft",
    reviewed: true,
  };
  expect((await stack.request(`outcomes/feedback/${recordId}`, other, "PATCH", edit)).status).toBe(
    404,
  );
  expect((await owner.client.from("interview_feedback").select("*")).error).not.toBeNull();
  await expect(
    stack.sql.query("update public.interview_feedback set question='Changed source' where id=$1", [
      recordId,
    ]),
  ).rejects.toThrow("RF_CONFLICT");
});
it("creates exactly one linked practice, pins the actual question and sends no analysis task", async () => {
  expect((await practice(recordId, other)).status).toBe(404);
  const requestKey = crypto.randomUUID(),
    response = await practice(recordId, owner, requestKey);
  expect(response.status).toBe(201);
  const result = feedbackPracticeResult.parse((await response.json()).data);
  sessionId = result.sessionId;
  const repeated = await practice(recordId, owner, requestKey);
  expect((await repeated.json()).data.sessionId).toBe(sessionId);
  const loaded = await stack.request(`interviews/${sessionId}`, owner);
  const session = sessionSchema.parse((await loaded.json()).data);
  expect(session.feedback_ref).toBe(recordId);
  expect(session.feedback_origin).toBe("practice");
  expect(sessionQuestions(session).find((q) => q.id === "evaluation")?.prompt).toBe(
    source.question,
  );
  expect(session.role_context).not.toContain(source.feedback);
  expect(session.role_context).not.toContain(source.originalAnswer);
  expect(session.answers).toEqual({});
  const listing = await stack.request("interviews", owner);
  expect(listing.status).toBe(200);
  expect((await listing.json()).data.ownerId).toBe(owner.id);
  const otherListing = await stack.request("interviews", other);
  expect((await otherListing.json()).data.ownerId).toBe(other.id);
  const tasks = await stack.sql.query(
    "select count(*) from public.identity_tasks where user_id=$1",
    [owner.id],
  );
  expect(Number(tasks.rows[0].count)).toBe(0);
  const coach = await stack.privileged.rpc("interview_coach_claim", {
    p_id: sessionId,
    p_owner: owner.id,
    p_revision: 1,
    p_kind: "questions",
    p_question: "evaluation",
  });
  expect(coach.error?.message).toBe("RF_CONFLICT");
  const edit = {
    expectedRevision: 1,
    reflection: "Own reflection",
    nextAnswer: "A revised draft",
    reviewed: true,
  };
  expect((await stack.request(`outcomes/feedback/${recordId}`, owner, "PATCH", edit)).status).toBe(
    200,
  );
  expect((await stack.request(`outcomes/feedback/${recordId}`, owner, "PATCH", edit)).status).toBe(
    409,
  );
});
it("preserves literal source provenance across ordinary same/alternate retakes and exposes answer evidence", async () => {
  const answer = "I would freeze a held-out set, compare a baseline and record failed cases.";
  expect(
    (
      await stack.request(`interviews/${sessionId}/answers`, owner, "PATCH", {
        expectedRevision: 1,
        answers: { evaluation: answer },
      })
    ).status,
  ).toBe(200);
  // Authored completed report fixture exercises retakes; no external model call is claimed.
  const report = {
    feedback: {
      reviews: [
        {
          answerRef: "evaluation",
          quote: "freeze a held-out set",
          strength: "Authored observation",
          improvement: "Authored improvement",
          practice: "Authored practice",
        },
      ],
    },
    courses: [],
    plan: [],
    provider: "authored-local-fixture",
    model: "no-external-call",
    templateVersion: "interview-report-v1",
    generatedAt: new Date().toISOString(),
  };
  await stack.sql.query(
    "update public.interview_sessions set state='completed',report=$2 where id=$1",
    [sessionId, report],
  );
  for (const retakeMode of ["same", "alternate"]) {
    const response = await stack.request(
      "interviews",
      owner,
      "POST",
      {
        locale: "en",
        level: "mid",
        weeklyHours: 1,
        retakeOf: sessionId,
        retakeMode,
        roleContext: `${source.title} · ${source.company}`,
      },
      { "Idempotency-Key": crypto.randomUUID() },
    );
    expect(response.status).toBe(201);
    const session = sessionSchema.parse((await response.json()).data);
    expect(session.feedback_ref).toBe(recordId);
    expect(sessionQuestions(session).find((q) => q.id === "evaluation")?.prompt).toBe(
      source.question,
    );
  }
  const list = await stack.request("outcomes/feedback", owner);
  const page = feedbackPageSchema.parse((await list.json()).data);
  const record = page.data.find((r) => r.id === recordId)!;
  expect(record.practices).toHaveLength(3);
  expect(record.practices.find((p) => p.id === sessionId)?.answer).toBe(answer);
  expect(record.practices.find((p) => p.id === sessionId)?.reviews[0].quote).toBe(
    "freeze a held-out set",
  );
  const exported = await stack.sql.query("select public.account_export_snapshot($1) as payload", [
    owner.id,
  ]);
  expect(
    exported.rows[0].payload.data.interviewFeedback.some((r: { id: string }) => r.id === recordId),
  ).toBe(true);
});
it("runs mobile record/reflection/reload and opens the recorded question directly in practice", async () => {
  const browser = await chromium.launch(),
    context = await browser.newContext({ viewport: { width: 390, height: 844 } });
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
    page.setDefaultTimeout(7000);
    await page.goto(`${stack.origin}/feedback/?record=${recordId}`);
    await page.getByRole("button", { name: "中文 繁體中文", exact: true }).click();
    await webExpect(page.getByRole("heading", { name: "面試回饋循環", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
    await webExpect(
      page.getByRole("heading", { name: "面接の振り返り", exact: true }),
    ).toBeVisible();
    await webExpect(page.locator("blockquote").first()).toHaveText(source.question);
    await page.getByRole("button", { name: "EN English", exact: true }).click();
    await page
      .getByLabel("Next answer draft", { exact: true })
      .fill("Authored improved answer draft for the next attempt.");
    const saved = page.waitForResponse(
      (r) =>
        r.status() === 200 &&
        r.request().method() === "PATCH" &&
        r.url().includes("/outcomes/feedback/"),
    );
    await page.getByRole("button", { name: "Save reflection", exact: true }).click();
    await saved;
    await page.reload();
    await webExpect(page.getByLabel("Next answer draft", { exact: true })).toHaveValue(
      "Authored improved answer draft for the next attempt.",
    );
    const created = page.waitForResponse(
      (r) =>
        r.status() === 201 && r.request().method() === "POST" && r.url().includes("/practice/"),
    );
    await page.getByRole("button", { name: "Create linked practice", exact: true }).click();
    const createdId = (await (await created).json()).data.sessionId;
    const link = page.locator(`a[href="/interviews/?session=${createdId}"]`);
    await webExpect(link).toBeVisible();
    await link.click();
    await webExpect(
      page.getByRole("heading", { name: source.question, exact: true }),
    ).toBeVisible();
    await webExpect(page.getByText("Recorded question", { exact: true })).toBeVisible();
    await webExpect(
      page.getByRole("button", { name: "Create questions for this role", exact: true }),
    ).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  } finally {
    await context.close();
    await browser.close();
  }
});
it("deletes source notes and every linked practice/report, including retakes, without request resurrection", async () => {
  expect(
    (await stack.request(`outcomes/feedback/${recordId}`, other, "DELETE", { expectedRevision: 3 }))
      .status,
  ).toBe(404);
  const before = await stack.sql.query(
    "select revision from public.interview_feedback where id=$1",
    [recordId],
  );
  const revision = before.rows[0].revision;
  expect(
    (
      await stack.request(`outcomes/feedback/${recordId}`, owner, "DELETE", {
        expectedRevision: revision,
      })
    ).status,
  ).toBe(200);
  expect((await stack.request(`interviews/${sessionId}`, owner)).status).toBe(404);
  const remaining = await stack.sql.query(
    "select count(*) from public.interview_sessions where feedback_ref=$1",
    [recordId],
  );
  expect(Number(remaining.rows[0].count)).toBe(0);
  expect(
    (await stack.request("outcomes/feedback", owner, "POST", source, { "Idempotency-Key": key }))
      .status,
  ).toBe(404);
});

it("opens a legacy RAG report, runs the public benchmark and repeats the original question", async () => {
  const started = await stack.request(
    "interviews",
    owner,
    "POST",
    { locale: "en", level: "mid", weeklyHours: 1 },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  expect(started.status).toBe(201);
  const { id } = sessionSchema.parse((await started.json()).data);
  const courseId = crypto.randomUUID();
  const practice = "Compare the citations on the same questions.";
  const evidenceUrl = "https://portfolio.test.invalid/rag-legacy-study";
  const report = {
    feedback: {
      reviews: [
        {
          answerRef: "retrieval",
          quote: "I compare cited passages.",
          strength: null,
          improvement: "Use a fixed set of questions.",
          practice,
        },
      ],
    },
    provider: "authored-local-fixture",
    model: "no-external-call",
    templateVersion: "interview-report-v1",
    generatedAt: new Date().toISOString(),
    courses: [
      {
        id: courseId,
        versionId: crypto.randomUUID(),
        title: "Authored retrieval course fixture",
        url: "https://www.deeplearning.ai/courses/building-evaluating-advanced-rag/",
        skill: "rag",
        language: "English",
        minutes: 60,
      },
    ],
    plan: [
      {
        week: 1,
        answerRef: "retrieval",
        practice,
        minutes: 20,
        courseId,
        studyMinutes: 15,
        lesson: "advanced-rag-pipeline",
      },
    ],
  };
  const progress = {
    "0": { evidenceUrl, reviews: 0, reviewedAt: null, nextDue: null },
  };
  await stack.sql.query(
    "update public.interview_sessions set state='completed',report=$2,answers=$3,practice=$4 where id=$1",
    [id, report, { retrieval: "I compare cited passages." }, progress],
  );
  const read = await stack.request(`interviews/${id}`, owner);
  expect(read.status).toBe(200);
  const restored = sessionSchema.parse((await read.json()).data);
  expect(restored.report?.feedback).toEqual(report.feedback);
  expect(restored.report?.plan[0]).toEqual({
    week: 1,
    answerRef: "retrieval",
    practice,
    minutes: 20,
    courseId,
    studyMinutes: 10,
  });
  expect(restored.practice).toEqual(progress);
  const history = await stack.request("interviews", owner);
  expect(history.status).toBe(200);
  expect((await history.json()).data.sessions).toContainEqual(restored);
  expect((await stack.request(`interviews/${id}`, other)).status).toBe(404);

  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addCookies(
      owner.cookie
        .split("; ")
        .filter(Boolean)
        .map((part) => {
          const i = part.indexOf("=");
          return { name: part.slice(0, i), value: part.slice(i + 1), url: stack.origin };
        }),
    );
    const page = await context.newPage();
    const reportUrl = `${stack.origin}/interviews/?session=${id}`;
    await page.goto(reportUrl);
    const task = page.getByRole("article", { name: practice, exact: true });
    const nextPractice = page.getByRole("region", { name: "Next practice", exact: true });
    const guideLink = nextPractice.getByRole("link", { name: /^Build a RAG portfolio project/ });
    const guidePath = `/courses/rag-project/#practiceSession=${id}&practiceTask=0`;
    await webExpect(
      nextPractice.getByRole("link", { name: /^Authored retrieval course fixture/ }),
    ).toHaveAttribute("href", report.courses[0].url);
    await webExpect(guideLink).toHaveAttribute("href", guidePath);
    await webExpect(guideLink).toHaveAttribute("rel", "noopener noreferrer");
    await webExpect(
      task.getByRole("link", { name: /^Build a RAG portfolio project/ }),
    ).toHaveAttribute("href", guidePath);
    await webExpect(task.getByLabel("Private evidence link (optional)")).toHaveValue(evidenceUrl);
    const popup = page.waitForEvent("popup");
    await guideLink.click();
    const guide = await popup;
    await webExpect(guide).toHaveURL(`${stack.origin}${guidePath}`);
    await webExpect(guide.getByText("Try the RAG starter dataset", { exact: true })).toBeVisible();
    expect(await guide.evaluate(() => document.referrer)).toBe("");
    const worksheet = guide.locator(".learning-rag-benchmark");
    await worksheet.getByText("RAG benchmark worksheet", { exact: true }).click();
    const answers = worksheet.locator("ol > li").first().getByRole("combobox");
    await answers.nth(0).selectOption("unsupported");
    await answers.nth(1).selectOption("supported");
    await webExpect(worksheet.getByRole("status")).toContainText(
      "Baseline passed 0 of 1. Reranked passed 1 of 1.",
    );
    const exported = guide.waitForEvent("download");
    await worksheet.getByRole("button", { name: "Download benchmark results" }).click();
    const content = await readFile(await (await exported).path(), "utf8");
    expect(content).toContain("Reranked passed 1 of 1.");
    expect(content).not.toContain(id);
    expect(content).not.toContain(evidenceUrl);

    const second = worksheet.locator("ol > li").nth(1).getByRole("combobox");
    await second.nth(0).selectOption("supported");
    await second.nth(1).selectOption("unsupported");
    const setupNote = "Local-only note: switched to the reranker on the same corpus.";
    const nextNote = "Local-only note: check a second retrieval failure.";
    await worksheet.getByText("Prepare a GitHub README", { exact: true }).click();
    await worksheet.getByRole("textbox", { name: "What changed between the runs?" }).fill(setupNote);
    await worksheet
      .getByRole("textbox", { name: "What failed or remains uncertain? What will you test next?" })
      .fill(nextNote);
    const checkpoint = worksheet.locator(".learning-rag-checkpoint");
    await checkpoint.getByText("Resume this worksheet later", { exact: true }).click();
    const checkpointDownload = guide.waitForEvent("download");
    await checkpoint.getByRole("button", { name: "Download worksheet checkpoint (JSON)" }).click();
    const checkpointBytes = await readFile(await (await checkpointDownload).path());
    expect(JSON.parse(checkpointBytes.toString())).toMatchObject({
      version: 2,
      notes: { setup: setupNote, next: nextNote },
    });

    const backToTask = guide.getByRole("link", { name: "Back to interview practice task" });
    await webExpect(backToTask).toHaveAttribute(
      "href",
      `/interviews/?session=${id}#interview-practice-0`,
    );
    await backToTask.click();
    await webExpect(guide.getByRole("article", { name: practice, exact: true })).toBeFocused();
    await guide.close();
    await webExpect(page).toHaveURL(reportUrl);
    await task.getByRole("button", { name: "Repeat the original core question" }).click();
    await webExpect(page).toHaveURL(/focus=retrieval/);
    const retakeId = new URL(page.url()).searchParams.get("session");
    expect(retakeId).not.toBe(id);
    const retake = sessionSchema.parse(
      (await (await stack.request(`interviews/${retakeId}`, owner)).json()).data,
    );
    expect(retake.retake_mode).toBe("same");
    expect(sessionQuestions(retake)).toEqual(sessionQuestions(restored));
    const original = sessionQuestions(restored).find(({ id }) => id === "retrieval")!.prompt;
    await webExpect(page.getByText(original, { exact: true }).first()).toBeVisible();
    const writes: string[] = [];
    const submittedBodies: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (request.method() !== "GET" && path.startsWith("/api/v1/")) {
        writes.push(path);
        submittedBodies.push(request.postData() ?? "");
      }
    });
    const reference = page.locator("details.learning-rag-checkpoint");
    await reference.getByText("Refer to your RAG benchmark results", { exact: true }).click();
    const picker = reference.getByLabel("Worksheet checkpoint file");
    await picker.setInputFiles({
      name: "wrong.json",
      mimeType: "application/json",
      buffer: Buffer.from("{}"),
    });
    await webExpect(reference.getByRole("alert")).toBeVisible();
    await picker.setInputFiles({
      name: "rolefoundry-rag-checkpoint.json",
      mimeType: "application/json",
      buffer: checkpointBytes,
    });
    await webExpect(reference.getByRole("status")).toContainText(
      "Baseline passed 1 of 2. Reranked passed 1 of 2. Regressions: 1.",
    );
    await webExpect(reference.getByRole("status")).toContainText(
      "Reranked cases to investigate: 2.",
    );
    const noteRegion = reference.getByRole("region", { name: "Worksheet notes in this tab" });
    await webExpect(noteRegion).toContainText(setupNote);
    await webExpect(noteRegion).toContainText(nextNote);
    await webExpect(page.getByLabel("Your answer")).toHaveValue("");
    expect(writes).toEqual([]);
    const retakeAnswer = "I used two paired questions and found one regression.";
    const retakeReport = {
      ...report,
      courses: [],
      plan: [],
      feedback: {
        reviews: [{ ...report.feedback.reviews[0], quote: "two paired questions" }],
      },
    };
    await page.route(`**/api/v1/interviews/${retakeId}/finish`, async (route) => {
      const finished = await route.fetch();
      if (!finished.ok()) return route.fulfill({ response: finished });
      // Complete the real sealed session with a local fixture in place of a paid report.
      await stack.sql.query(
        "update public.interview_sessions set state='completed',report=$2 where id=$1",
        [retakeId, retakeReport],
      );
      const completed = await stack.request(`interviews/${retakeId}`, owner);
      await route.fulfill({ response: finished, json: await completed.json() });
    });
    await page.getByLabel("Your answer").fill(retakeAnswer);
    await page.getByRole("button", { name: "Finish and review" }).click();
    const reflection = page.getByRole("region", { name: "Retake reflection" });
    await webExpect(
      reflection.getByRole("blockquote").filter({ hasText: "I compare cited passages." }),
    ).toBeVisible();
    await webExpect(
      reflection.getByRole("blockquote").filter({ hasText: "two paired questions" }),
    ).toBeVisible();
    const reportReference = reflection.locator("details.learning-rag-checkpoint");
    const comparison = "Baseline passed 1 of 2. Reranked passed 1 of 2. Regressions: 1.";
    await webExpect(reportReference.getByRole("status")).toContainText(comparison);
    await webExpect(
      reportReference.getByRole("region", { name: "Worksheet notes in this tab" }),
    ).toContainText(nextNote);

    expect(writes).toContain(`/api/v1/interviews/${retakeId}/finish`);
    expect(submittedBodies.join("\n")).not.toContain(setupNote);
    expect(submittedBodies.join("\n")).not.toContain(nextNote);
    const stored = await (await stack.request(`interviews/${retakeId}`, owner)).text();
    expect(stored).not.toContain(setupNote);
    expect(stored).not.toContain(nextNote);
    await page.reload();
    await webExpect(reflection).toBeVisible();
    await webExpect(reportReference.getByRole("status")).toHaveCount(0);
    await webExpect(
      reportReference.getByRole("region", { name: "Worksheet notes in this tab" }),
    ).toHaveCount(0);
    writes.length = 0;
    await reportReference.getByText("Refer to your RAG benchmark results", { exact: true }).click();
    await reportReference.getByLabel("Worksheet checkpoint file").setInputFiles({
      name: "rolefoundry-rag-checkpoint.json",
      mimeType: "application/json",
      buffer: checkpointBytes,
    });
    await webExpect(reportReference.getByRole("status")).toContainText(comparison);
    await webExpect(
      reportReference.getByRole("region", { name: "Worksheet notes in this tab" }),
    ).toContainText(nextNote);
    expect(writes).toEqual([]);
    await reportReference.getByRole("button", { name: "Clear worksheet reference" }).click();
    await webExpect(reportReference.getByRole("status")).toHaveCount(0);
    await webExpect(
      reportReference.getByText("Refer to your RAG benchmark results", { exact: true }),
    ).toBeFocused();
    expect((await stack.request(`interviews/${retakeId}`, other)).status).toBe(404);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  } finally {
    await browser.close();
  }
});

it("carries lesson practice into a private portfolio draft and repeats its original question", async () => {
  const courseId = crypto.randomUUID();
  const gradedCourseId = crypto.randomUUID();
  const evidenceUrl = "https://portfolio.test.invalid/evaluation-work";
  const started = await stack.request(
    "interviews",
    owner,
    "POST",
    { locale: "en", level: "mid", weeklyHours: 1 },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  expect(started.status).toBe(201);
  const saved = sessionSchema.parse((await started.json()).data);
  const sessionId = saved.id;
  const report = {
    feedback: {
      reviews: [
        {
          answerRef: "evaluation",
          quote: "I use held-out examples.",
          strength: null,
          improvement: "Describe error cases.",
          practice: "Run a held-out evaluation.",
        },
        {
          answerRef: "evaluation-followup",
          quote: "I compare human labels.",
          strength: null,
          improvement: "Explain one disagreement.",
          practice: "Record a disagreement as a regression case.",
        },
      ],
    },
    provider: "authored-local-fixture",
    model: "no-external-call",
    templateVersion: "interview-report-v1",
    generatedAt: new Date().toISOString(),
    courses: [
      {
        id: courseId,
        versionId: crypto.randomUUID(),
        title: "Authored evaluation course fixture",
        url: "https://www.deeplearning.ai/courses/evaluating-ai-agents/",
        skill: "evaluation",
        language: "English",
        minutes: 60,
      },
      {
        id: gradedCourseId,
        versionId: crypto.randomUUID(),
        title: "Authored model grader fixture",
        url: "https://www.deeplearning.ai/courses/automated-testing-llmops/",
        skill: "evaluation",
        language: "English",
        minutes: 60,
      },
    ],
    plan: [
      {
        week: 1,
        answerRef: "project",
        practice: "Summarize the project goals.",
        minutes: 15,
        courseId: null,
      },
      {
        week: 1,
        answerRef: "evaluation",
        practice: "Run a held-out evaluation.",
        minutes: 30,
        studyMinutes: 7,
        lesson: "agent-evaluation",
        courseId,
      },
      {
        week: 1,
        answerRef: "evaluation-followup",
        practice: "Record a disagreement as a regression case.",
        minutes: 30,
        studyMinutes: 7,
        lesson: "model-graded-evals",
        courseId: gradedCourseId,
      },
    ],
  };
  // Isolated authored report; no external provider call or completion claim.
  await stack.sql.query(
    "update public.interview_sessions set state='completed',report=$2,answers=$3 where id=$1",
    [
      sessionId,
      report,
      { evaluation: "I use held-out examples.", "evaluation-followup": "I compare human labels." },
    ],
  );
  const path = `interviews/${sessionId}/practice/1/portfolio`;
  expect((await stack.request(path, owner)).status).toBe(404);
  const updated = await stack.request(`interviews/${sessionId}/practice`, owner, "PATCH", {
    index: 1,
    expectedRevision: saved.revision,
    evidenceUrl,
    reviewed: false,
  });
  expect(updated.status).toBe(200);
  expect((await stack.request(path, other)).status).toBe(404);
  expect((await stack.request(path)).status).toBe(401);
  const draft = await stack.request(path, owner);
  expect(draft.status).toBe(200);
  expect((await draft.json()).data).toEqual({
    ownerId: owner.id,
    sessionId,
    taskIndex: 1,
    url: evidenceUrl,
    skill: "evaluation",
    courseTitle: report.courses[0].title,
  });
  const before = (await (await stack.request("evidence", owner)).json()).data as {
    label: string;
  }[];
  expect(before.some((evidence) => evidence.label === "Interview practice work sample")).toBe(
    false,
  );

  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addCookies(
      owner.cookie
        .split("; ")
        .filter(Boolean)
        .map((part) => {
          const i = part.indexOf("=");
          return { name: part.slice(0, i), value: part.slice(i + 1), url: stack.origin };
        }),
    );
    let page = await context.newPage();
    await page.goto(`${stack.origin}/interviews/?session=${sessionId}`);
    const nextPractice = page.getByRole("region", { name: "Next practice", exact: true });
    const openNext = nextPractice.getByRole("button", { name: "Open next practice", exact: true });
    const intro = page.getByRole("article", { name: "Summarize the project goals." });
    const lesson = page.getByRole("article", { name: "Run a held-out evaluation." });
    await webExpect(nextPractice).toContainText("Summarize the project goals.");
    await webExpect(nextPractice).toContainText("15 minutes");
    await openNext.click();
    await webExpect(intro).toBeFocused();
    const browse = intro.getByRole("link", { name: /^Explore Product thinking courses/ });
    await webExpect(browse).toHaveAttribute("href", "/courses/?skill=product");
    await webExpect(browse).toHaveAttribute("rel", "noopener noreferrer");
    const openedCatalog = page.waitForEvent("popup");
    await browse.click();
    const catalog = await openedCatalog;
    await webExpect(catalog).toHaveURL(`${stack.origin}/courses/?skill=product`);
    await webExpect(catalog.getByLabel("Course skill filter")).toHaveValue("product");
    await catalog.close();
    await webExpect(page).toHaveURL(`${stack.origin}/interviews/?session=${sessionId}`);
    const openings = intro.getByRole("link", { name: /^Find roles requiring Product thinking/ });
    await webExpect(openings).toHaveCount(0);
    await intro.getByRole("button", { name: "Mark practice reviewed" }).click();
    await webExpect(openings).toHaveAttribute("href", "/jobs/?requiredSkill=product");
    await webExpect(openings).toHaveAttribute("rel", "noopener noreferrer");
    const openedJobs = page.waitForEvent("popup");
    await openings.click();
    const jobs = await openedJobs;
    await webExpect(jobs).toHaveURL(`${stack.origin}/jobs/?requiredSkill=product`);
    await webExpect(jobs.getByLabel("Required skill", { exact: true })).toHaveValue("product");
    expect(await jobs.evaluate(() => document.referrer)).toBe("");
    await jobs.close();
    await webExpect(page).toHaveURL(`${stack.origin}/interviews/?session=${sessionId}`);
    await webExpect(nextPractice).toContainText("Run a held-out evaluation.");
    await openNext.click();
    await webExpect(lesson).toBeFocused();
    await webExpect(
      lesson.getByRole("link", { name: /^Build a RAG portfolio project/ }),
    ).toHaveCount(0);
    const quickPractice = lesson.getByRole("link", {
      name: /^Find 30-minute AI evaluation practice/,
    });
    const quickPath = "/courses/?skill=evaluation&time=practice-30";
    await webExpect(quickPractice).toHaveAttribute("href", quickPath);
    await context.route(/\/api\/v1\/courses\/?\?/, async (route) => {
      const query = new URL(route.request().url()).searchParams;
      if (query.get("skill") === "evaluation" && query.get("time") === "practice-30") {
        await route.fulfill({
          json: { data: [], nextCursor: null, revision: 0, dictionaryVersion: 1 },
        });
      } else {
        await route.continue();
      }
    });
    const openedQuickPractice = page.waitForEvent("popup");
    await quickPractice.click();
    const quickCatalog = await openedQuickPractice;
    await webExpect(quickCatalog).toHaveURL(`${stack.origin}${quickPath}`);
    await webExpect(quickCatalog.getByLabel("Time available")).toHaveValue("practice-30");
    await quickCatalog.getByRole("button", { name: "Show courses of any duration" }).click();
    await webExpect(quickCatalog).toHaveURL(`${stack.origin}/courses/?skill=evaluation`);
    await webExpect(quickCatalog.getByLabel("Course skill filter")).toHaveValue("evaluation");
    await webExpect(quickCatalog.getByLabel("Time available")).toHaveValue("");
    await webExpect(
      quickCatalog.getByRole("heading", { name: "Reviewed course resources" }),
    ).toBeFocused();
    await quickCatalog.close();
    const originalEvaluationFollowup = sessionQuestions(saved).find(
      (question) => question.id === "evaluation",
    )!.followup;
    const followupReview = page.getByRole("article").filter({
      has: page.getByRole("heading", { name: originalEvaluationFollowup, exact: true }),
    });
    await webExpect(followupReview).toContainText("Study recommended for this answer");
    await webExpect(followupReview).toContainText("Authored model grader fixture");
    await webExpect(followupReview).toContainText("Automating Model-Graded Evals · 7 minutes");
    await webExpect(followupReview).not.toContainText("Authored evaluation course fixture");
    const originalEvaluationPrompt = sessionQuestions(saved).find(
      (question) => question.id === "evaluation",
    )!.prompt;
    const coreReview = page.getByRole("article").filter({
      has: page.getByRole("heading", { name: originalEvaluationPrompt, exact: true }),
    });
    await webExpect(coreReview).toContainText("Authored evaluation course fixture");
    await webExpect(coreReview).toContainText("Adding structure to your evaluations · 7 minutes");
    await webExpect(coreReview).not.toContainText("Authored model grader fixture");
    await followupReview.getByRole("button", { name: "Open the practice for this answer" }).click();
    await webExpect(
      page.getByRole("article", { name: "Record a disagreement as a regression case." }),
    ).toBeFocused();
    const regressionTask = page.getByRole("article", {
      name: "Record a disagreement as a regression case.",
    });
    const regressionLink = regressionTask.getByRole("link", {
      name: /^Practice LLM regression testing/,
    });
    await webExpect(regressionLink).toHaveAttribute(
      "href",
      `/courses/llm-regression/#practiceSession=${sessionId}&practiceTask=2`,
    );
    const regressionPopup = page.waitForEvent("popup");
    await regressionLink.click();
    const regression = await regressionPopup;
    await regression.getByRole("radio", { name: "Hold the release" }).check();
    await regression.getByRole("button", { name: "Check release decision" }).click();
    const rehearseRegression = regression.getByRole("link", {
      name: "Rehearse your release decision",
    });
    await webExpect(rehearseRegression).toHaveAttribute(
      "href",
      `/warmup/?llmRegression=hold#practiceSession=${sessionId}&practiceTask=2`,
    );
    await rehearseRegression.click();
    const regressionBack = regression.getByRole("link", {
      name: "Back to interview practice task",
    });
    await webExpect(regressionBack).toHaveAttribute(
      "href",
      `/interviews/?session=${sessionId}#interview-practice-2`,
    );
    await regressionBack.click();
    await webExpect(
      regression.getByRole("article", {
        name: "Record a disagreement as a regression case.",
      }),
    ).toBeFocused();
    await regression.close();
    await webExpect(lesson.getByRole("heading", { name: "Recommended lesson" })).toBeVisible();
    const returnFragment = `#practiceSession=${sessionId}&practiceTask=1`;
    const agentPractice = nextPractice.getByRole("link", {
      name: /^Practice evaluating AI agents/,
    });
    const agentPath = `/courses/agent-evaluation/${returnFragment}`;
    await webExpect(
      nextPractice.getByRole("link", { name: /^Authored evaluation course fixture/ }),
    ).toHaveAttribute("href", report.courses[0].url);
    await webExpect(nextPractice).toContainText("Adding structure to your evaluations");
    await webExpect(agentPractice).toHaveAttribute("href", agentPath);
    await webExpect(
      lesson.getByRole("link", { name: /^Practice evaluating AI agents/ }),
    ).toHaveAttribute("href", agentPath);
    const worksheetPopup = page.waitForEvent("popup");
    await agentPractice.click();
    const worksheet = await worksheetPopup;
    await webExpect(worksheet).toHaveURL(
      `${stack.origin}/courses/agent-evaluation/${returnFragment}`,
    );
    expect(await worksheet.evaluate(() => document.referrer)).toBe("");
    const backToTask = worksheet.getByRole("link", { name: "Back to interview practice task" });
    await webExpect(backToTask).toHaveCount(0);
    for (const [index, choice] of ["route", "argument", "pass", "pass"].entries()) {
      await worksheet.getByLabel(`First issue in trace ${index + 1}`).selectOption(choice);
    }
    await worksheet.getByRole("button", { name: "Check trace labels" }).click();
    const traceDownload = worksheet.waitForEvent("download");
    await worksheet.getByRole("button", { name: "Download trace checkpoint (JSON)" }).click();
    const traceBytes = await readFile(await (await traceDownload).path());
    expect(JSON.parse(traceBytes.toString())).toEqual({
      format: "rolefoundry-agent-trace-checkpoint",
      version: 1,
      answers: {
        "tool-choice": "route",
        "tool-argument": "argument",
        "final-claim": "pass",
        "preserves-uncertainty": "pass",
      },
    });
    await webExpect(backToTask).toHaveAttribute(
      "href",
      `/interviews/?session=${sessionId}#interview-practice-1`,
    );
    await webExpect(
      worksheet.getByRole("link", { name: "Rehearse these trace results" }),
    ).toHaveAttribute(
      "href",
      `/warmup/?traceReview=route%2Cargument%2Cpass%2Cpass${returnFragment}`,
    );
    await backToTask.click();
    const originalTask = worksheet.getByRole("article", { name: "Run a held-out evaluation." });
    await webExpect(originalTask).toBeFocused();
    await webExpect(
      originalTask.getByRole("button", { name: "Repeat the original core question" }),
    ).toBeEnabled();
    const carriedMessage =
      "Your agent trace results are ready to use when you repeat this question.";
    await webExpect(originalTask).toContainText(carriedMessage);
    await webExpect(
      worksheet.getByRole("article", { name: "Record a disagreement as a regression case." }),
    ).not.toContainText(carriedMessage);
    await webExpect(lesson).not.toContainText(carriedMessage);
    await webExpect(
      lesson.getByText("Adding structure to your evaluations", { exact: false }),
    ).toBeVisible();
    await webExpect(
      lesson.getByRole("link", { name: /^Open official course outline/ }),
    ).toHaveAttribute("href", report.courses[0].url);
    const discussionUrl =
      "https://community.deeplearning.ai/c/short-course-q-a/evaluating-ai-agents/504";
    const discussionLink = lesson.getByRole("link", { name: /^DeepLearning.AI course Q&A/ });
    await webExpect(discussionLink).toHaveAttribute("href", discussionUrl);
    await webExpect(discussionLink).toHaveAttribute("rel", "noopener noreferrer");
    await context.route(discussionUrl, (route) =>
      route.fulfill({ body: "Official forum fixture" }),
    );
    const openedForum = page.waitForEvent("popup");
    const outbound = context.waitForEvent("request", (request) => request.url() === discussionUrl);
    await discussionLink.click();
    const forum = await openedForum;
    await webExpect(forum).toHaveURL(discussionUrl);
    expect((await (await outbound).allHeaders()).referer).toBeUndefined();
    await webExpect(page).toHaveURL(`${stack.origin}/interviews/?session=${sessionId}`);
    await forum.close();
    const exerciseLink = lesson.getByRole("link", { name: /^Practice with this course/ });
    const coursePath = `/warmup/?course=${courseId}&courseVersion=${report.courses[0].versionId}`;
    await webExpect(exerciseLink).toHaveAttribute(
      "href",
      `${coursePath}&lesson=agent-evaluation${returnFragment}`,
    );
    const courseApi = new RegExp(`/api/v1/courses/${courseId}/?$`);
    const { id, versionId, title, url, language } = report.courses[0];
    const publicCourse = courseSchema.parse({
      id,
      versionId,
      title,
      url,
      language,
      providerId: "deeplearning-ai",
      providerName: "DeepLearning.AI",
      summary: "Authored review of agent evaluation.",
      skills: ["evaluation"],
      prerequisiteSkills: [],
      prerequisiteCourseIds: [],
      difficulty: "Beginner",
      format: "Short course",
      officialMinutes: 60,
      editorialMinutes: null,
      durationNote: "Authored test fixture",
      practice: {
        prompt: "Write a general course exercise.",
        completionCriteria: "Describe a baseline.",
        minutes: 20,
      },
      version: 1,
      revision: 1,
      availability: "available",
      lastReviewedAt: null,
      dictionaryVersion: 1,
      source: {
        id: crypto.randomUUID(),
        name: "Official course link",
        publisher: "DeepLearning.AI",
        rightsSummary: "Public link and original editorial material",
        isDemo: false,
      },
    });
    await context.route(courseApi, (route) => route.fulfill({ json: { data: publicCourse } }));
    const popup = page.waitForEvent("popup");
    const exerciseResponse = context.waitForEvent("response", {
      predicate: (response) => courseApi.test(response.url()),
      timeout: 5000,
    });
    const warmupRequest = context.waitForEvent("request", {
      predicate: (request) =>
        request.isNavigationRequest() && new URL(request.url()).pathname === "/warmup/",
      timeout: 5000,
    });
    await exerciseLink.click();
    const warmup = await popup;
    expect((await warmupRequest).url()).toBe(
      `${stack.origin}${coursePath}&lesson=agent-evaluation`,
    );
    expect((await exerciseResponse).status()).toBe(200);
    await webExpect(warmup.getByRole("region", { name: "Reviewed course exercise" })).toContainText(
      "Adding structure to your evaluations",
    );
    await webExpect(
      warmup.getByText("Write a general course exercise.", { exact: true }),
    ).toHaveCount(0);
    await warmup.getByLabel("Outcome and supporting evidence").fill("Three of five cases passed.");
    const reuse = warmup.waitForEvent("download");
    await warmup.getByRole("button", { name: "Download reusable draft (JSON)" }).click();
    const exported = JSON.parse(await readFile(await (await reuse).path(), "utf8"));
    expect(exported.question).toContain("Evaluate two versions of one agent step");
    expect(exported.role).toBeNull();
    expect(JSON.stringify(exported)).not.toContain(sessionId);
    const back = warmup.getByRole("link", { name: "Back to interview practice task" });
    await webExpect(back).toHaveAttribute(
      "href",
      `/interviews/?session=${sessionId}#interview-practice-1`,
    );
    warmup.once("dialog", (dialog) => void dialog.dismiss());
    await back.click();
    await webExpect(warmup.getByLabel("Outcome and supporting evidence")).toHaveValue(
      "Three of five cases passed.",
    );
    warmup.on("dialog", (dialog) => void dialog.accept());
    await back.click();
    await webExpect(warmup).toHaveURL(
      `${stack.origin}/interviews/?session=${sessionId}#interview-practice-1`,
    );
    await webExpect(
      warmup.getByRole("article", { name: "Run a held-out evaluation." }),
    ).toBeFocused();
    for (const invalid of [
      "lesson=model-graded-evals",
      "lesson=agent-evaluation&lesson=agent-evaluation",
      "lesson=agent-evaluation&workSample=1",
    ]) {
      await warmup.goto(`${stack.origin}${coursePath}&${invalid}`);
      await webExpect(
        warmup.getByText("This course exercise is unavailable.", { exact: false }),
      ).toBeVisible();
    }
    await context.unroute(courseApi);
    await warmup.goto(`${stack.origin}${coursePath}&lesson=agent-evaluation`);
    await webExpect(
      warmup.getByText("This course exercise is unavailable.", { exact: false }),
    ).toBeVisible();
    await webExpect(warmup.getByLabel("Outcome and supporting evidence")).toBeEnabled();
    await webExpect(back).toHaveCount(0);
    await webExpect(page).toHaveURL(`${stack.origin}/interviews/?session=${sessionId}`);
    await warmup.close();
    const sampleLink = lesson.getByRole("link", { name: /^Build an interview work sample/ });
    await webExpect(sampleLink).toHaveAttribute(
      "href",
      `${coursePath}&workSample=1${returnFragment}`,
    );
    await webExpect(sampleLink).toHaveAttribute("rel", "noopener noreferrer");
    const samplePopup = page.waitForEvent("popup");
    await sampleLink.click();
    const sample = await samplePopup;
    await webExpect(
      sample.getByText("This course exercise is unavailable.", { exact: false }),
    ).toBeVisible();
    await webExpect(page).toHaveURL(`${stack.origin}/interviews/?session=${sessionId}`);
    await sample.close();
    await page
      .getByRole("article", { name: "Summarize the project goals." })
      .getByRole("button", { name: "Repeat the original core question" })
      .click();
    await webExpect(page).toHaveURL(/focus=project/);
    const practiceOnlyRetakeId = new URL(page.url()).searchParams.get("session");
    expect(practiceOnlyRetakeId).not.toBe(sessionId);
    const practiceOnlyRetake = sessionSchema.parse(
      (await (await stack.request(`interviews/${practiceOnlyRetakeId}`, owner)).json()).data,
    );
    expect(practiceOnlyRetake.retake_mode).toBe("same");
    expect(sessionQuestions(practiceOnlyRetake)).toEqual(sessionQuestions(saved));
    await webExpect(
      page.getByText("Use your work sample in this answer", { exact: true }),
    ).toHaveCount(0);
    await page.goto(`${stack.origin}/interviews/?session=${sessionId}`);
    await nextPractice.getByRole("link", { name: "Draft a portfolio reference" }).click();
    await webExpect(page).toHaveURL(/\/skills\/\?practiceSession=/);
    await webExpect(page.getByLabel("Evidence type")).toHaveValue("portfolio-reference");
    await webExpect(page.getByLabel("Portfolio URL")).toHaveValue(evidenceUrl);
    await webExpect(page.getByLabel("Context", { exact: true })).toHaveValue(
      "Practice resource: Authored evaluation course fixture",
    );
    await page.getByLabel("Evidence label").fill("Evaluation work sample");
    await page.getByRole("button", { name: "Add evidence", exact: true }).click();
    await webExpect(
      page.getByRole("heading", { name: "Evaluation work sample", exact: true }),
    ).toBeVisible();
    const otherEvidence = (await (await stack.request("evidence", other)).json()).data as {
      label: string;
    }[];
    expect(otherEvidence.some((item) => item.label === "Evaluation work sample")).toBe(false);

    await page.getByRole("link", { name: "Back to interview practice task" }).click();
    await webExpect(page).toHaveURL(/#interview-practice-1$/);
    await webExpect(
      page.getByRole("article", { name: "Run a held-out evaluation." }),
    ).toBeFocused();
    const posted: string[] = [];
    page = worksheet;
    page.on("request", (request) => {
      if (request.method() === "POST" && new URL(request.url()).pathname === "/api/v1/interviews") {
        posted.push(request.postData() ?? "");
      }
    });
    await worksheet
      .getByRole("region", { name: "Next practice", exact: true })
      .getByRole("button", { name: "Repeat the original core question" })
      .click();
    await webExpect(page).toHaveURL(/focus=evaluation/);
    expect(new URL(page.url()).hash).toBe("");
    const retakeId = new URL(page.url()).searchParams.get("session");
    expect(retakeId).not.toBe(sessionId);
    const retake = sessionSchema.parse(
      (await (await stack.request(`interviews/${retakeId}`, owner)).json()).data,
    );
    expect(retake.retake_mode).toBe("same");
    expect(sessionQuestions(retake)).toEqual(sessionQuestions(saved));
    expect(retake.answers).toEqual({});
    const prompt = sessionQuestions(retake).find(
      (question) => question.id === "evaluation",
    )!.prompt;
    await webExpect(page.getByText(prompt, { exact: true }).first()).toBeVisible();
    await webExpect(page.getByText("3 of 4 trace labels match the rubric.")).toBeVisible();
    expect(posted).toHaveLength(1);
    expect(posted[0]).not.toContain("preserves-uncertainty");
    expect(page.url()).not.toContain("traceReview");
    await page.reload();
    await webExpect(page.getByText("3 of 4 trace labels match the rubric.")).toHaveCount(0);
    await webExpect(page.getByText(prompt, { exact: true }).first()).toBeVisible();
    const prep = page.locator("details").filter({
      has: page.getByText("Use your work sample in this answer", { exact: true }),
    });
    await prep.locator("summary").click();
    const coreTask = prep.getByRole("listitem").filter({ hasText: "Run a held-out evaluation." });
    await webExpect(coreTask).toContainText(
      "Compare pass rates on the same cases and explain which failure blocks release.",
    );
    const privateSample = coreTask.getByRole("link", { name: /^Open saved work sample/ });
    await webExpect(privateSample).toHaveAttribute("href", evidenceUrl);
    await webExpect(privateSample).toHaveAttribute("rel", "noopener noreferrer");
    const original = coreTask.getByRole("link", { name: /^Open original practice task/ });
    await webExpect(original).toHaveAttribute(
      "href",
      `/interviews/?session=${sessionId}#interview-practice-1`,
    );
    const followupTask = prep.getByRole("listitem").filter({
      hasText: "Record a disagreement as a regression case.",
    });
    await webExpect(followupTask).toContainText(
      "Compare model grades with the same human labels and identify a disagreement to retest.",
    );
    await webExpect(
      followupTask.getByRole("link", { name: /^Open saved work sample/ }),
    ).toHaveCount(0);
    await webExpect(page.getByRole("textbox", { name: "Your answer" })).toHaveValue("");
    const reference = page.locator("details").filter({
      has: page.getByText("Refer to your agent trace results", { exact: true }),
    });
    await reference.locator("summary").click();
    const picker = reference.getByLabel("Worksheet checkpoint file");
    await picker.setInputFiles({
      name: "invalid.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        '{"format":"rolefoundry-agent-trace-checkpoint","version":1,"answers":{}}',
      ),
    });
    await webExpect(reference.getByRole("alert")).toBeVisible();
    const requests: string[] = [];
    page.on("request", (request) => {
      if (request.method() !== "GET" && new URL(request.url()).pathname.startsWith("/api/v1/")) {
        requests.push(request.postData() ?? "");
      }
    });
    await picker.setInputFiles({
      name: "rolefoundry-agent-trace-checkpoint.json",
      mimeType: "application/json",
      buffer: traceBytes,
    });
    await webExpect(reference.getByRole("status")).toHaveText(
      "3 of 4 trace labels match the rubric.",
    );
    await webExpect(reference.getByText(/Rubric: Unsupported final answer/)).toBeVisible();
    await webExpect(page.getByRole("textbox", { name: "Your answer" })).toHaveValue("");
    expect(requests).toEqual([]);
    const retakeAnswer =
      "I compare 4 of 5 passing cases against the previous 3 of 5. One severe routing failure blocks release.";
    const retakeReport = {
      ...report,
      courses: [],
      plan: [],
      feedback: {
        reviews: [
          {
            ...report.feedback.reviews[0],
            quote: "4 of 5 passing cases",
            strength: "You gave a measured baseline.",
          },
          {
            ...report.feedback.reviews[1],
            quote: "one disputed human label",
            strength: "You identified a case to retest.",
          },
        ],
      },
    };
    await page.route(`**/api/v1/interviews/${retakeId}/finish`, async (route) => {
      const finished = await route.fetch();
      if (!finished.ok()) return route.fulfill({ response: finished });
      await stack.sql.query(
        "update public.interview_sessions set state='completed',report=$2,answers=$3 where id=$1",
        [
          retakeId,
          retakeReport,
          {
            evaluation: retakeAnswer,
            "evaluation-followup": "I recorded one disputed human label and reran that case.",
          },
        ],
      );
      const completed = await stack.request(`interviews/${retakeId}`, owner);
      await route.fulfill({ response: finished, json: await completed.json() });
    });
    await page.getByRole("textbox", { name: "Your answer" }).fill(retakeAnswer);
    await page.getByRole("button", { name: "Finish and review" }).click();
    expect((await stack.request(`interviews/${retakeId}`, other)).status).toBe(404);
    const reflection = page.getByRole("region", { name: "Retake reflection" });
    const reportReference = reflection.locator("details.learning-rag-checkpoint");
    await webExpect(reportReference.getByRole("status")).toHaveText(
      "3 of 4 trace labels match the rubric.",
    );
    expect(requests.length).toBeGreaterThan(0);
    expect(requests.join("\n")).not.toContain("preserves-uncertainty");
    expect(await (await stack.request(`interviews/${retakeId}`, owner)).text()).not.toContain(
      "preserves-uncertainty",
    );
    await page.reload();
    await webExpect(reflection).toBeVisible();
    await webExpect(reportReference.getByRole("status")).toHaveCount(0);
    await webExpect(
      reflection.getByRole("heading", { name: "First answer" }).first(),
    ).toBeVisible();
    await webExpect(
      reflection.getByRole("heading", { name: "Retake answer" }).first(),
    ).toBeVisible();
    await webExpect(
      reflection.locator("blockquote").filter({ hasText: "I use held-out examples." }),
    ).toBeVisible();
    await webExpect(reflection.getByText("4 of 5 passing cases", { exact: true })).toBeVisible();
    await webExpect(
      reflection.getByText(
        "Compare pass rates on the same cases and explain which failure blocks release.",
      ),
    ).toBeVisible();
    const followupPrompt = sessionQuestions(retake).find(
      (question) => question.id === "evaluation",
    )!.followup;
    await reflection.getByText(followupPrompt, { exact: true }).click();
    const followup = reflection.locator("details.interview-retake-question").filter({
      has: page.locator("summary").filter({ hasText: followupPrompt }),
    });
    await webExpect(
      followup.getByText("Automating Model-Graded Evals", { exact: true }),
    ).toBeVisible();
    await webExpect(
      followup.getByText(
        "Compare model grades with the same human labels and identify a disagreement to retest.",
      ),
    ).toBeVisible();
    await webExpect(
      followup.getByRole("link", { name: "Add a work sample to the original practice task" }),
    ).toHaveAttribute("href", new RegExp(`session=${sessionId}#interview-practice-2$`));
    await reflection.getByText(followupPrompt, { exact: true }).click();
    await webExpect(reflection.getByText(retakeAnswer)).toBeHidden();
    await reflection
      .locator("details.interview-retake-question")
      .first()
      .getByText("Read full answer", { exact: true })
      .last()
      .click();
    await webExpect(reflection.getByText(retakeAnswer)).toBeVisible();
    expect(await reflection.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
      true,
    );
    const draftFromRetake = reflection.getByRole("link", {
      name: "Draft a portfolio reference from this practice",
    });
    await webExpect(draftFromRetake).toBeVisible();
    await draftFromRetake.click({ timeout: 5000 });
    await webExpect(page).toHaveURL(/\/skills\/\?.*practiceRetake=/);
    await webExpect(page.getByLabel("Portfolio URL")).toHaveValue(evidenceUrl);
    await webExpect(page.getByLabel("Context", { exact: true })).toHaveValue(
      "Practice resource: Authored evaluation course fixture",
    );
    await webExpect(page.getByText(retakeAnswer)).toHaveCount(0);
    await page.getByRole("link", { name: "Back to retake reflection" }).click({ timeout: 5000 });
    await webExpect(page).toHaveURL(/#interview-retake-reflection$/);
    await webExpect(reflection).toBeFocused();

    const latestOriginal = sessionSchema.parse(
      (await (await stack.request(`interviews/${sessionId}`, owner)).json()).data,
    );
    const cleared = await stack.request(`interviews/${sessionId}/practice`, owner, "PATCH", {
      index: 1,
      expectedRevision: latestOriginal.revision,
      evidenceUrl: "",
      reviewed: false,
    });
    expect(cleared.status).toBe(200);
    await page.reload();
    await reflection
      .getByRole("link", { name: "Add a work sample to the original practice task" })
      .first()
      .click({ timeout: 5000 });
    await webExpect(page).toHaveURL(new RegExp(`session=${sessionId}#interview-practice-1$`));
    await webExpect(originalTask).toBeFocused();
    await webExpect(originalTask.getByLabel("Private evidence link (optional)")).toHaveValue("");
  } finally {
    await browser.close();
  }
});

it("returns from the inference benchmark to the exact private interview task", async () => {
  const started = await stack.request(
    "interviews",
    owner,
    "POST",
    { locale: "en", level: "mid", weeklyHours: 1 },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  const { id } = sessionSchema.parse((await started.json()).data);
  const courseId = crypto.randomUUID();
  const quote = "Private benchmark answer fixture.";
  const practice = "Compare deployment settings on held-out requests.";
  const report = {
    feedback: {
      reviews: [
        {
          answerRef: "evaluation",
          quote,
          strength: null,
          improvement: "Quantify latency.",
          practice,
        },
      ],
    },
    provider: "authored-local-fixture",
    model: "no-external-call",
    templateVersion: "interview-report-v1",
    generatedAt: new Date().toISOString(),
    courses: [
      {
        id: courseId,
        versionId: crypto.randomUUID(),
        title: "Authored inference course",
        url: "https://www.deeplearning.ai/courses/fast-and-efficient-llm-inference-with-vllm",
        skill: "evaluation",
        language: "English",
        minutes: 80,
      },
    ],
    plan: [
      {
        week: 1,
        answerRef: "evaluation",
        practice,
        minutes: 30,
        studyMinutes: 15,
        lesson: "inference-benchmark",
        courseId,
      },
    ],
  };
  await stack.sql.query(
    "update public.interview_sessions set state='completed',report=$2,answers=$3 where id=$1",
    [id, report, { evaluation: quote }],
  );
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
    await context.addCookies(
      owner.cookie
        .split("; ")
        .filter(Boolean)
        .map((part) => {
          const i = part.indexOf("=");
          return { name: part.slice(0, i), value: part.slice(i + 1), url: stack.origin };
        }),
    );
    const page = await context.newPage();
    await page.goto(`${stack.origin}/interviews/?session=${id}`);
    const next = page.getByRole("region", { name: "Next practice", exact: true });
    const link = next.getByRole("link", { name: /^Compare LLM inference configurations/ });
    const hash = `#practiceSession=${id}&practiceTask=0`;
    await webExpect(link).toHaveAttribute("href", `/courses/vllm-benchmark/${hash}`);
    await webExpect(next.getByRole("link", { name: /evaluating AI agents/ })).toHaveCount(0);
    const opened = page.waitForEvent("popup");
    await link.click();
    const worksheet = await opened;
    const back = worksheet.getByRole("link", { name: "Back to interview practice task" });
    await webExpect(back).toHaveAttribute(
      "href",
      `/interviews/?session=${id}#interview-practice-0`,
    );
    expect(await worksheet.evaluate(() => document.referrer)).toBe("");
    await worksheet.getByLabel("Target workload").selectOption("batch");
    const file = worksheet.waitForEvent("download");
    await worksheet
      .getByRole("button", { name: "Download portfolio draft (JSON)" })
      .first()
      .click();
    const text = await readFile(await (await file).path(), "utf8");
    expect(text).not.toContain(id);
    expect(text).not.toContain(quote);
    await worksheet.evaluate(() => {
      location.hash += "&practiceTask=4";
    });
    await webExpect(back).toHaveCount(0);
    await worksheet.evaluate((value) => {
      location.hash = value;
    }, hash);
    await back.click();
    await webExpect(worksheet.getByRole("article", { name: practice })).toBeFocused();
  } finally {
    await browser.close();
  }
});
