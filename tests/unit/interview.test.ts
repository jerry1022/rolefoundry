import { describe, expect, it, vi } from "vitest";
import {
  interviewSpec,
  reportRequest,
  buildReport,
  interviewCourseSkills,
} from "../../src/modules/interview/report";
import { InterviewService } from "../../src/modules/interview/service";
import type { InterviewRepository } from "../../src/modules/interview/ports";
import {
  dueInterviewActions,
  interviewPracticeWorkshop,
  nextPracticeActions,
  reportPracticeSchedule,
} from "../../src/modules/interview/next-actions";
import type { LearningCourse } from "../../src/modules/learning/model";
import { reportSchema, sessionSchema } from "../../src/modules/interview/model";
import { sameQuestionReflections } from "../../src/modules/interview/retake-reflection";
const session = sessionSchema.parse({
  id: "00000000-0000-4000-8000-000000000001",
  locale: "ja",
  level: "mid",
  weekly_hours: 1,
  revision: 1,
  state: "sealed",
  answers: { project: "I compared the baseline against a held out evaluation set." },
  report: null,
  error_code: null,
  attempts: 0,
  retake_of: null,
  created_at: "2026-12-01",
  updated_at: "2026-12-01",
  lease_until: null,
});
const request = reportRequest(
  session,
  "00000000-0000-4000-8000-000000000002",
  "00000000-0000-4000-8000-000000000003",
);
const review = {
  answerRef: "project",
  quote: "compared the baseline",
  strength: "A baseline is explicit.",
  improvement: "Explain the metric.",
  practice: "Define a metric and compare ten examples.",
};
function reviewedCourse(overrides: Partial<LearningCourse> = {}): LearningCourse {
  return {
    id: crypto.randomUUID(),
    versionId: crypto.randomUUID(),
    version: 1,
    revision: 1,
    providerId: "deeplearning-ai",
    providerName: "DeepLearning.AI",
    title: "Fictional course used in a local test",
    url: "https://www.deeplearning.ai/courses/fictional-local-fixture/",
    summary: "Authored test fixture.",
    skills: ["product"],
    prerequisiteSkills: [],
    prerequisiteCourseIds: [],
    difficulty: "Intermediate",
    language: "en",
    format: "Short Course",
    officialMinutes: 50,
    editorialMinutes: null,
    durationNote: "Test duration",
    practice: { prompt: "Build an example.", completionCriteria: "Save an example.", minutes: 15 },
    availability: "available",
    lastReviewedAt: "2026-12-01",
    dictionaryVersion: 1,
    source: {
      id: crypto.randomUUID(),
      name: "Fixture",
      publisher: "Fixture",
      rightsSummary: "Fictional",
      isDemo: false,
    },
    ...overrides,
  };
}

describe("interview evidence and plan boundaries", () => {
  it("pairs only same-session retake prompts with grounded feedback on both answers", () => {
    const report = buildReport(
      session,
      { reviews: [review] },
      [],
      "provider",
      "model",
      "2026-12-01",
    );
    const previous = { ...session, report, state: "completed" as const };
    const current = {
      ...previous,
      id: crypto.randomUUID(),
      retake_mode: "same" as const,
      retake_of: previous.id,
    };
    expect(sameQuestionReflections(previous, current)).toMatchObject([{ ref: "project" }]);
    expect(sameQuestionReflections(previous, { ...current, retake_mode: "alternate" })).toEqual([]);
    expect(sameQuestionReflections(previous, { ...current, question_form: 1 })).toEqual([]);
    expect(
      sameQuestionReflections(previous, { ...current, answers: { project: "Different answer." } }),
    ).toEqual([]);
    expect(
      sameQuestionReflections(previous, { ...current, retake_of: crypto.randomUUID() }),
    ).toEqual([]);
  });
  it("rejects fabricated quotes and duplicate answer judgments", () => {
    expect(interviewSpec.verify!({ reviews: [review] }, request)).toBe(true);
    expect(
      interviewSpec.verify!(
        { reviews: [{ ...review, quote: "Invented personal achievement" }] },
        request,
      ),
    ).toBe(false);
    expect(interviewSpec.verify!({ reviews: [review, review] }, request)).toBe(false);
  });
  it("requires practice to accompany an improvement", () => {
    expect(interviewSpec.verify!({ reviews: [{ ...review, practice: null }] }, request)).toBe(
      false,
    );
  });
  it("marks very short answers as insufficient instead of requiring impossible quotes", () => {
    const value = reportRequest(
      { ...session, answers: { project: session.answers.project, retrieval: "ok" } },
      request.ownerId,
      request.taskId,
    );
    expect(value.allowedRefs).toEqual(["project"]);
  });
  it("minimizes contacts and preserves the requested interview language", () => {
    const value = reportRequest(
      { ...session, answers: { project: "Contact me at private@example.com for the details." } },
      request.ownerId,
      request.taskId,
    );
    expect(value.locale).toBe("ja");
    expect(JSON.stringify(value)).not.toContain("private@example.com");
  });
  it("treats the role as context rather than answer evidence", () => {
    const value = reportRequest(
      { ...session, role_context: "RAG engineer contact hiring@example.com" },
      request.ownerId,
      request.taskId,
    );
    expect(value.segments.find((segment) => segment.label === "job context")?.text).not.toContain(
      "hiring@example.com",
    );
    expect(value.allowedRefs).not.toContain("target-role");
    expect(
      interviewSpec.verify!({ reviews: [{ ...review, answerRef: "target-role" }] }, value),
    ).toBe(false);
  });
  it("shows only three due actions and defers future spaced reviews", () => {
    const report = buildReport(
      session,
      { reviews: [review] },
      [],
      "lunaroute",
      "test",
      "2026-12-01T00:00:00Z",
    );
    const completed = {
      ...session,
      state: "completed" as const,
      report,
      practice: {
        "0": { reviews: 1, reviewedAt: "2026-12-01", nextDue: "2026-12-02", evidenceUrl: "" },
      },
    };
    expect(nextPracticeActions([completed], Date.parse("2026-12-01T12:00:00Z"))).toEqual([]);
    expect(reportPracticeSchedule(completed)[0]).toMatchObject({
      index: 0,
      due: Date.parse("2026-12-02"),
    });
    expect(nextPracticeActions([completed], Date.parse("2026-12-03"))).toHaveLength(1);
    const active = Array.from({ length: 5 }, (_, index) => ({
      ...session,
      id: String(index),
      state: "active" as const,
    }));
    expect(nextPracticeActions(active, Date.now())).toHaveLength(3);
    expect(dueInterviewActions(active, Date.now())).toHaveLength(5);
    expect(dueInterviewActions([completed], Date.parse("2026-12-03"))).toMatchObject([
      { kind: "practice", index: 0, item: { minutes: 60 }, due: Date.parse("2026-12-02") },
    ]);
  });
  it("picks a reviewed course that fits the question, depth and time independent of catalog order", () => {
    const short = reviewedCourse();
    const long = reviewedCourse({ officialMinutes: 300 });
    const tooAdvanced = reviewedCourse({ difficulty: "Advanced", officialMinutes: 40 });
    const unrelated = reviewedCourse({ skills: ["rag"], officialMinutes: 15 });
    const nonProvider = reviewedCourse({ providerId: "external", officialMinutes: 15 });
    const foreignHost = reviewedCourse({
      url: "https://example.invalid/course",
      officialMinutes: 15,
    });
    const retired = reviewedCourse({ availability: "retired", officialMinutes: 15 });
    const demo = reviewedCourse({ source: { ...short.source, isDemo: true }, officialMinutes: 15 });
    const choices = [nonProvider, foreignHost, retired, demo, long, tooAdvanced, unrelated, short];
    const generate = (courses: LearningCourse[]) =>
      buildReport(session, { reviews: [review] }, courses, "lunaroute", "test", "2026-12-01");
    const result = generate(choices);
    expect(result).toEqual(generate([...choices].reverse()));
    expect(result.courses).toMatchObject([
      {
        id: short.id,
        versionId: short.versionId,
        minutes: 50,
        skill: "product",
        fit: { difficulty: "Intermediate", durationBasis: "official" },
      },
    ]);
    expect(result.plan).toMatchObject([
      { week: 1, courseId: short.id, minutes: 60, studyMinutes: 30 },
      { week: 2, courseId: short.id, minutes: 60, studyMinutes: 20 },
    ]);
    const advanced = buildReport(
      { ...session, level: "senior" },
      { reviews: [review] },
      choices,
      "lunaroute",
      "test",
      "2026-12-01",
    );
    expect(advanced.courses[0].id).toBe(tooAdvanced.id);
    expect(reportSchema.parse(JSON.parse(JSON.stringify(result)))).toEqual(result);
  });

  it("covers distinct interview skill gaps before assigning another exercise in the same skill", () => {
    const feedback = {
      reviews: [
        review,
        { ...review, answerRef: "project-followup" },
        { ...review, answerRef: "collaboration" },
        { ...review, answerRef: "retrieval" },
        { ...review, answerRef: "evaluation" },
      ],
    };
    const courses = [
      reviewedCourse(),
      reviewedCourse({ skills: ["rag"] }),
      reviewedCourse({ skills: ["evaluation"] }),
    ];
    const result = buildReport(session, feedback, courses, "lunaroute", "test", "2026-12-01");
    expect(interviewCourseSkills(session, feedback)).toEqual(["product", "rag", "evaluation"]);
    expect(result.feedback).toEqual(feedback);
    expect(result.plan.filter((item) => item.week === 1)).toMatchObject([
      { answerRef: "project", courseId: courses[0].id, minutes: 20 },
      { answerRef: "retrieval", courseId: courses[1].id, minutes: 20 },
      { answerRef: "evaluation", courseId: courses[2].id, minutes: 20 },
    ]);
    const narrow = buildReport(
      session,
      { reviews: feedback.reviews.slice(0, 2) },
      courses,
      "lunaroute",
      "test",
      "2026-12-01",
    );
    expect(narrow.plan.filter((item) => item.week === 1).map((item) => item.answerRef)).toEqual([
      "project",
      "project-followup",
    ]);
  });

  it.each(["LLM regression testing", "LLM 回歸測試", "LLM 回帰テスト"])(
    "prefers the course for the specific feedback topic %s over a shorter course in the same skill",
    (topic) => {
      const agentEvals = reviewedCourse({
        url: "https://www.deeplearning.ai/courses/evaluating-ai-agents",
        skills: ["evaluation"],
        officialMinutes: 40,
      });
      const regression = reviewedCourse({
        url: "https://www.deeplearning.ai/courses/automated-testing-llmops/",
        skills: ["evaluation"],
        officialMinutes: 52,
      });
      const insight = {
        ...review,
        answerRef: "evaluation",
        improvement: topic,
        practice: "Evaluate AI agents with a short set of examples.",
      };
      const generate = (courses: LearningCourse[]) =>
        buildReport(session, { reviews: [insight] }, courses, "lunaroute", "test", "2026-12-01");
      const result = generate([agentEvals, regression]);
      expect(result.courses.map(({ id }) => id)).toEqual([regression.id]);
      expect(result.plan[0]).toMatchObject({
        courseId: regression.id,
        lesson: "model-graded-evals",
        studyMinutes: 7,
      });
      expect(result).toEqual(generate([regression, agentEvals]));
      expect(generate([{ ...regression, difficulty: "Advanced" }, agentEvals]).courses[0].id).toBe(
        agentEvals.id,
      );
      expect(generate([{ ...regression, availability: "retired" }, agentEvals]).courses[0].id).toBe(
        agentEvals.id,
      );
    },
  );

  it.each([
    "What changes with reranking?",
    "重排序會改善什麼？",
    "リランキングで何が変わりますか？",
  ])("uses the original follow-up topic %s while staying within the intended skill", (prompt) => {
    const reranking = reviewedCourse({
      url: "https://www.deeplearning.ai/courses/advanced-retrieval-for-ai",
      skills: ["rag"],
      officialMinutes: 52,
    });
    const ragEvaluation = reviewedCourse({
      url: "https://www.deeplearning.ai/courses/building-evaluating-advanced-rag",
      skills: ["rag"],
      officialMinutes: 47,
    });
    const ineligible = reviewedCourse({
      url: "https://www.deeplearning.ai/courses/advanced-retrieval-for-ai",
      skills: ["product"],
      officialMinutes: 30,
    });
    const result = buildReport(
      {
        ...session,
        custom_questions: {
          retrieval: { prompt: "Describe your RAG evaluation.", hint: "", quote: "" },
        },
        coaching: {
          retrieval: { prompt, hint: "", quote: "" },
        },
      },
      { reviews: [{ ...review, answerRef: "retrieval-followup" }] },
      [ragEvaluation, reranking, ineligible],
      "lunaroute",
      "test",
      "2026-12-01",
    );
    expect(result.plan[0]).toMatchObject({ courseId: reranking.id, lesson: "reranking" });
  });

  it("allocates part of a long course without using practice time twice or guessing a course duration", () => {
    const long = reviewedCourse({ officialMinutes: 300 });
    const report = buildReport(
      session,
      { reviews: [review, { ...review, answerRef: "project-followup" }] },
      [long],
      "lunaroute",
      "test",
      "2026-12-01",
    );
    expect(report.courses.map((course) => course.id)).toEqual([long.id]);
    for (const week of [1, 2]) {
      const items = report.plan.filter((item) => item.week === week);
      expect(items.reduce((sum, item) => sum + item.minutes, 0)).toBe(60);
      expect(
        items.every((item) => item.studyMinutes === 15 && item.minutes - item.studyMinutes === 15),
      ).toBe(true);
    }
    const unknown = reviewedCourse({ officialMinutes: null });
    const limited = buildReport(
      session,
      { reviews: [review] },
      [unknown],
      "lunaroute",
      "test",
      "2026-12-01",
    );
    expect(limited.courses[0]).toMatchObject({ minutes: null, fit: { durationBasis: "unknown" } });
    expect(limited.plan.map((item) => item.studyMinutes ?? 0)).toEqual([30, 0]);
  });

  it("schedules a matching reviewed lesson once and preserves the weekly practice budget", () => {
    const retrieval = reviewedCourse({
      url: "https://www.deeplearning.ai/courses/advanced-retrieval-for-ai",
      skills: ["rag"],
      officialMinutes: 52,
    });
    const evaluation = reviewedCourse({
      url: "https://www.deeplearning.ai/courses/evaluating-ai-agents/",
      skills: ["evaluation"],
      officialMinutes: 136,
    });
    const generic = reviewedCourse({ skills: ["evaluation"], officialMinutes: 12 });
    const feedback = {
      reviews: ["retrieval", "retrieval-followup", "evaluation"].map((answerRef) => ({
        ...review,
        answerRef,
      })),
    };
    const create = (courses: LearningCourse[]) =>
      buildReport(session, feedback, courses, "lunaroute", "test", "2026-12-01");
    const result = create([generic, evaluation, retrieval]);
    expect(reportSchema.parse(JSON.parse(JSON.stringify(result)))).toEqual(result);
    expect(result.plan.filter((item) => item.lesson)).toMatchObject([
      { answerRef: "retrieval", lesson: "reranking", courseId: retrieval.id, studyMinutes: 6 },
      {
        answerRef: "evaluation",
        lesson: "agent-evaluation",
        courseId: evaluation.id,
        studyMinutes: 7,
      },
    ]);
    expect(result.plan.every((item) => item.minutes === 20)).toBe(true);
    const wrongHost = { ...evaluation, url: evaluation.url.replace("www.", "learn.") };
    expect(create([generic, wrongHost]).plan.some((item) => item.lesson)).toBe(false);
  });

  it("keeps a 15-minute lesson out of a 10-minute study slot and still recommends its course", () => {
    const longLesson = reviewedCourse({
      url: "https://www.deeplearning.ai/courses/building-evaluating-advanced-rag",
      skills: ["rag"],
      officialMinutes: 60,
    });
    const shortLesson = reviewedCourse({
      url: "https://www.deeplearning.ai/courses/advanced-retrieval-for-ai",
      skills: ["rag"],
      officialMinutes: 52,
    });
    const feedback = {
      reviews: ["project", "retrieval", "evaluation"].map((answerRef) => ({
        ...review,
        answerRef,
      })),
    };
    const generate = (weeklyHours: number, courses: LearningCourse[]) =>
      reportSchema.parse(
        buildReport(
          { ...session, weekly_hours: weeklyHours },
          feedback,
          courses,
          "provider",
          "model",
          "2026-12-01",
        ),
      );
    const onlyLongCourse = generate(1, [longLesson]);
    const firstWeek = onlyLongCourse.plan.filter(({ week }) => week === 1);
    const retrieval = firstWeek.find(({ answerRef }) => answerRef === "retrieval");
    expect(firstWeek.reduce((total, item) => total + item.minutes, 0)).toBe(60);
    expect(retrieval).toMatchObject({ minutes: 20, studyMinutes: 10, courseId: longLesson.id });
    expect(retrieval?.lesson).toBeUndefined();

    const fitting = generate(1, [longLesson, shortLesson]);
    expect(fitting.plan.find(({ lesson }) => lesson)).toMatchObject({
      courseId: shortLesson.id,
      lesson: "reranking",
      studyMinutes: 6,
    });
    const spacious = generate(2, [longLesson]);
    expect(spacious.plan.find(({ lesson }) => lesson)).toMatchObject({
      courseId: longLesson.id,
      lesson: "advanced-rag-pipeline",
      studyMinutes: 15,
    });
  });

  it("opens older over-budget reports without rewriting the feedback or changing task positions", () => {
    const course = reviewedCourse({
      url: "https://www.deeplearning.ai/courses/building-evaluating-advanced-rag",
      skills: ["rag"],
    });
    const report = buildReport(
      session,
      { reviews: [{ ...review, answerRef: "retrieval" }] },
      [course],
      "provider",
      "model",
      "2026-12-01",
    );
    const legacyTask = { ...report.plan[0], minutes: 20 };
    const saved = {
      ...session,
      state: "completed",
      report: { ...report, plan: [legacyTask, report.plan[1]] },
      practice: {
        "0": {
          evidenceUrl: "https://portfolio.test.invalid/rag",
          reviews: 0,
          reviewedAt: null,
          nextDue: null,
        },
      },
    };
    expect(reportSchema.safeParse(saved.report).success).toBe(false);
    const restored = sessionSchema.parse(saved);
    const { lesson: _lesson, ...planned } = legacyTask;
    expect(restored.report).toEqual({
      ...report,
      plan: [{ ...planned, studyMinutes: 10 }, report.plan[1]],
    });
    expect(restored.practice).toEqual(saved.practice);
    expect(
      sessionSchema.safeParse({
        ...saved,
        report: { ...report, plan: [{ ...legacyTask, studyMinutes: 17 }] },
      }).success,
    ).toBe(false);
  });

  it("recommends human approval practice after agent safety feedback", () => {
    const course = reviewedCourse({
      url: "https://www.deeplearning.ai/courses/event-driven-agentic-document-workflows",
      skills: ["agents"],
      officialMinutes: 90,
    });
    const report = buildReport(
      session,
      { reviews: [{ ...review, answerRef: "safety" }] },
      [course],
      "lunaroute",
      "test",
      "2026-12-01",
    );
    expect(reportSchema.parse(JSON.parse(JSON.stringify(report)))).toEqual(report);
    expect(report.plan).toMatchObject([
      { week: 1, courseId: course.id, lesson: "agent-human-review", studyMinutes: 8 },
      { week: 2, courseId: null },
    ]);
    expect(report.plan[1].lesson).toBeUndefined();
  });

  it("settles valid feedback without retrying when optional scoped course lookup fails", async () => {
    const id = session.id;
    const taskId = "00000000-0000-4000-8000-000000000003";
    const token = "00000000-0000-4000-8000-000000000004";
    const owner = "00000000-0000-4000-8000-000000000005";
    const claim = vi.fn().mockResolvedValue({ session, taskId, token });
    const settle = vi.fn().mockResolvedValue(true);
    const find = vi.fn().mockResolvedValue(session);
    const store = { claim, settle, find } as unknown as InterviewRepository;
    const analyze = vi.fn().mockResolvedValue({
      feedback: { reviews: [review] },
      provider: "lunaroute",
      model: "fixture",
      metadata: {},
      code: null,
    });
    const list = vi.fn().mockRejectedValue(new Error("course catalog lookup failed"));
    const service = new InterviewService(store, { enabled: () => true, analyze }, { list });
    const signal = new AbortController().signal;

    await expect(service.report(id, owner, signal)).resolves.toBe(session);
    expect(list).toHaveBeenCalledExactlyOnceWith(["product"], signal);
    expect(settle).toHaveBeenCalledExactlyOnceWith(
      id,
      owner,
      token,
      expect.objectContaining({
        courseCoverage: "unavailable",
        courses: [],
        plan: expect.arrayContaining([
          expect.objectContaining({ answerRef: "project", courseId: null }),
        ]),
      }),
      {},
      null,
    );
  });

  it("keeps practice within each week's budget without inventing courses", () => {
    const report = buildReport(
      session,
      { reviews: [review] },
      [],
      "lunaroute",
      "test-model",
      "2026-12-01",
    );
    expect(report.courses).toEqual([]);
    for (const week of [1, 2])
      expect(
        report.plan.filter((p) => p.week === week).reduce((n, p) => n + p.minutes, 0),
      ).toBeLessThanOrEqual(60);
    expect(report.plan.every((p) => p.courseId === null)).toBe(true);
  });
});

it.each([
  ["project", "product", "spec-driven-development-with-coding-agents", "feature-validation", 4],
  ["retrieval", "rag", "building-agentic-rag-with-llamaindex", "rag-query-routing", 9],
  [
    "evaluation",
    "evaluation",
    "fast-and-efficient-llm-inference-with-vllm",
    "inference-benchmark",
    15,
  ],
  [
    "evaluation",
    "evaluation",
    "building-and-evaluating-data-agents",
    "data-agent-observations",
    16,
  ],
  ["evaluation", "evaluation", "safe-and-reliable-ai-via-guardrails", "answer-guardrail", 11],
] as const)(
  "pins a reviewed %s lesson only within the weekly study allowance (%s, %s)",
  (answerRef, skill, path, lesson, duration) => {
    const course = reviewedCourse({
      url: "https://www.deeplearning.ai/courses/" + path,
      skills: [skill],
      officialMinutes: 80,
    });
    const build = (reviews: (typeof review)[]) =>
      buildReport(session, { reviews }, [course], "lunaroute", "test", "2026-12-01");
    const report = build([{ ...review, answerRef }]);
    expect(report.plan[0]).toMatchObject({
      courseId: course.id,
      studyMinutes: duration,
      lesson,
      week: 1,
    });
    expect(report.plan[1].lesson).toBeUndefined();
    expect(reportSchema.safeParse(report).success).toBe(true);
    const packed = build(
      ["project", "retrieval", "evaluation"].map((ref) => ({ ...review, answerRef: ref })),
    );
    const first = packed.plan.find((row) => row.week === 1 && row.answerRef === answerRef)!;
    expect(first.minutes).toBe(20);
    expect(first.studyMinutes).toBe(Math.min(duration, 10));
    expect(first.lesson).toBe(duration > 10 ? undefined : lesson);
  },
);

it("routes reviewed benchmarks before generic skill workshops", () => {
  expect(interviewPracticeWorkshop("evaluation", "inference-benchmark")).toBe("inference");
  expect(interviewPracticeWorkshop("prompting", "prompt-iteration")).toBe("prompt");
  expect(interviewPracticeWorkshop("evaluation", "data-agent-observations")).toBeUndefined();
  expect(interviewPracticeWorkshop("evaluation", "answer-guardrail")).toBeUndefined();
  expect(interviewPracticeWorkshop("rag", "rag-query-routing")).toBeUndefined();
  expect(interviewPracticeWorkshop("evaluation")).toBe("agent");
  expect(interviewPracticeWorkshop("rag")).toBe("rag");
});

it.each([
  [
    "retrieval",
    "rag",
    "building-agentic-rag-with-llamaindex",
    "rag-query-routing",
    "advanced-retrieval-for-ai",
    ["RAG query routing", "RAG 查詢分流", "RAGのクエリルーティング"],
  ],
  [
    "evaluation",
    "evaluation",
    "building-and-evaluating-data-agents",
    "data-agent-observations",
    "evaluating-ai-agents",
    ["Data agent evals", "資料代理評估", "データエージェントの評価"],
  ],
  [
    "evaluation",
    "evaluation",
    "safe-and-reliable-ai-via-guardrails",
    "answer-guardrail",
    "evaluating-ai-agents",
    ["LLM guardrails", "LLM 護欄", "LLMのガードレール"],
  ],
  [
    "evaluation",
    "evaluation",
    "fast-and-efficient-llm-inference-with-vllm",
    "inference-benchmark",
    "evaluating-ai-agents",
    ["Benchmark vLLM", "量測 vLLM", "ｖＬＬＭ で測定"],
  ],
  [
    "project",
    "product",
    "spec-driven-development-with-coding-agents",
    "feature-validation",
    "ai-for-everyone",
    ["Spec-driven development", "規格驅動開發", "仕様駆動開発"],
  ],
] as const)(
  "uses %s feedback to prefer a specific %s lesson on %s",
  (answerRef, skill, path, lesson, alternate, clues) => {
    const makeCourse = (slug: string, officialMinutes: number) =>
      reviewedCourse({
        skills: [skill],
        url: "https://www.deeplearning.ai/courses/" + slug,
        officialMinutes,
      });
    const specific = makeCourse(path, 90);
    const shorter = makeCourse(alternate, 25);
    for (const improvement of clues) {
      const report = buildReport(
        session,
        { reviews: [{ ...review, answerRef, improvement }] },
        [shorter, specific],
        "lunaroute",
        "test",
        "2026-12-01",
      );
      expect(report.plan[0], improvement).toMatchObject({ courseId: specific.id, lesson });
    }
  },
);
