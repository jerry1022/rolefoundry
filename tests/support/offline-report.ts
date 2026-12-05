import { sessionSchema } from "../../src/modules/interview/model";
export const offlineReportFixture = () =>
  sessionSchema.parse({
    id: "00000000-0000-4000-8000-000000000001",
    locale: "ja",
    level: "mid",
    weekly_hours: 2,
    revision: 4,
    state: "completed",
    answers: { project: "比較した基準、そして改善 🧭. Full answer stays private." },
    custom_questions: {
      project: {
        prompt: "Authored role-specific project question",
        hint: "Hidden hint",
        quote: "Hidden context quote",
      },
    },
    coaching: {
      project: {
        prompt: "Authored follow-up",
        hint: "Hidden coaching hint",
        quote: "Hidden coaching quote",
      },
    },
    practice: {
      "0": {
        evidenceUrl: "https://private.test.invalid/portfolio",
        reviews: 1,
        reviewedAt: "2026-12-05",
        nextDue: "2026-12-06",
      },
    },
    role_context: "Hidden role context",
    error_code: null,
    attempts: 1,
    retake_of: null,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-05T00:00:00Z",
    lease_until: null,
    report: {
      feedback: {
        reviews: [
          {
            answerRef: "project",
            quote: "比較した基準、そして改善 🧭",
            strength: "具体例がある。",
            improvement: "Explain the chosen metric.\nCompare failures.",
            practice: "Review ten examples.",
          },
        ],
      },
      courses: [
        {
          id: "00000000-0000-4000-8000-000000000003",
          versionId: "00000000-0000-4000-8000-000000000004",
          title: "Authored public resource",
          url: "https://www.deeplearning.ai/short-courses/",
          skill: "evaluation",
          language: "English",
          minutes: 60,
        },
      ],
      plan: [
        {
          week: 1,
          answerRef: "project",
          practice: "Practice with one concrete failure case.",
          minutes: 30,
          courseId: null,
        },
      ],
      provider: "Fixture provider",
      model: "Fixture model",
      templateVersion: "interview-report-v1",
      generatedAt: "2026-12-05T00:00:00Z",
    },
  });

export function offlineLessonReportFixture() {
  const session = offlineReportFixture();
  const report = session.report!;
  const course = report.courses[0];
  course.url = "https://www.deeplearning.ai/courses/evaluating-ai-agents/";
  Object.assign(report.plan[0], {
    courseId: course.id,
    studyMinutes: 7,
    lesson: "agent-evaluation",
  });
  return sessionSchema.parse(session);
}
