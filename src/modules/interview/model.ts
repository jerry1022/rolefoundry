import { z } from "zod";
import { courseLessons } from "../learning/course-lessons";
export const interviewLocale = z.enum(["en", "zh-TW", "ja"]);
export type InterviewLocale = z.infer<typeof interviewLocale>;
export const questionIds = [
  "project",
  "retrieval",
  "evaluation",
  "safety",
  "collaboration",
] as const;
export type QuestionId = (typeof questionIds)[number];
export const answerId = z.enum(
  questionIds.flatMap((id) => [id, `${id}-followup`]) as [string, ...string[]],
);
export const answersSchema = z.record(
  z.string().refine((value) => answerId.safeParse(value).success),
  z.string().trim().max(4000),
);
export const interviewRoleContextLimit = 4000;
export const startSchema = z
  .object({
    locale: interviewLocale,
    level: z.enum(["junior", "mid", "senior"]),
    weeklyHours: z.number().min(1).max(10),
    retakeOf: z.uuid().optional(),
    applicationId: z.uuid().optional(),
    retakeMode: z.enum(["same", "alternate"]).default("same"),
    roleContext: z.string().trim().max(interviewRoleContextLimit).default(""),
  })
  .strict()
  .refine((input) => input.retakeMode !== "alternate" || Boolean(input.retakeOf), {
    message: "A different set requires a previous interview.",
    path: ["retakeMode"],
  })
  .refine((input) => !(input.retakeOf && input.applicationId), {
    message: "A retake uses the application from its original interview.",
    path: ["applicationId"],
  });
export const saveSchema = z
  .object({ expectedRevision: z.number().int().positive(), answers: answersSchema })
  .strict();
export const reviewSchema = z
  .object({
    answerRef: z.string().max(40),
    quote: z.string().min(1).max(600),
    strength: z.string().min(1).max(800).nullable(),
    improvement: z.string().min(1).max(800).nullable(),
    practice: z.string().min(1).max(800).nullable(),
  })
  .strict();
export const feedbackSchema = z.object({ reviews: z.array(reviewSchema).min(1).max(10) }).strict();
export type Feedback = z.infer<typeof feedbackSchema>;
export const recommendationSchema = z.object({
  id: z.uuid(),
  versionId: z.uuid(),
  title: z.string(),
  url: z.url(),
  skill: z.string(),
  language: z.string().nullable(),
  minutes: z.number().int().positive().nullable(),
  fit: z
    .object({
      difficulty: z.enum(["Beginner", "Intermediate", "Advanced", "Unknown"]),
      durationBasis: z.enum(["official", "editorial", "unknown"]),
    })
    .optional(),
});
export const courseCoverageSchema = z.enum(["complete", "limited", "unavailable"]);
export type CourseCoverage = z.infer<typeof courseCoverageSchema>;
const interviewPlanTaskSchema = z.object({
  week: z.number().int().min(1).max(2),
  answerRef: z.string(),
  practice: z.string(),
  minutes: z.number().int().positive(),
  courseId: z.uuid().nullable(),
  studyMinutes: z.number().int().positive().optional(),
  lesson: z.enum(Object.keys(courseLessons) as (keyof typeof courseLessons)[]).optional(),
});
const interviewReportFields = z.object({
  feedback: feedbackSchema,
  courses: z.array(recommendationSchema).max(3),
  courseCoverage: courseCoverageSchema.optional(),
  plan: z.array(interviewPlanTaskSchema).max(6),
  provider: z.string(),
  model: z.string(),
  templateVersion: z.literal("interview-report-v1"),
  generatedAt: z.string(),
});
export const reportSchema = interviewReportFields.extend({
  plan: z
    .array(
      interviewPlanTaskSchema.refine(
        (task) =>
          (task.studyMinutes === undefined ||
            (task.courseId !== null && task.studyMinutes <= Math.floor(task.minutes / 2))) &&
          (!task.lesson ||
            (task.week === 1 && task.studyMinutes === courseLessons[task.lesson].minutes)),
      ),
    )
    .max(6),
});

const savedReportSchema = interviewReportFields
  .transform((report) => ({
    ...report,
    plan: report.plan.map((task) => {
      const studyBudget = Math.floor(task.minutes / 2);
      const { lesson, studyMinutes, ...rest } = task;
      // Earlier reports could save a whole first-week lesson that exceeded its allotted study time.
      if (
        task.week === 1 &&
        task.courseId &&
        lesson &&
        studyMinutes === courseLessons[lesson].minutes &&
        studyBudget >= 10 &&
        studyMinutes > studyBudget
      )
        return { ...rest, studyMinutes: studyBudget };
      return task;
    }),
  }))
  .pipe(reportSchema);

export type InterviewReport = z.infer<typeof reportSchema>;
export const practiceUpdateSchema = z
  .object({
    expectedRevision: z.number().int().positive(),
    index: z.number().int().min(0).max(5),
    evidenceUrl: z
      .string()
      .max(2000)
      .refine((value) => {
        if (!value) return true;
        try {
          const url = new URL(value);
          return url.protocol === "https:" && !url.username && !url.password;
        } catch {
          return false;
        }
      }),
    reviewed: z.boolean(),
  })
  .strict();
export const practiceEntrySchema = z.object({
  evidenceUrl: z.string(),
  reviews: z.number().int().nonnegative(),
  reviewedAt: z.string().nullable(),
  nextDue: z.string().nullable(),
});
export const sessionSchema = z.object({
  application_id: z.uuid().nullable().optional(),
  feedback_ref: z.uuid().nullable().optional(),
  feedback_question_id: z.enum(questionIds).nullable().optional(),
  feedback_origin: z.enum(["real", "practice"]).nullable().optional(),
  question_form: z.number().int().min(0).max(2).default(0),
  retake_mode: z.enum(["initial", "same", "alternate"]).default("initial"),
  question_set: z
    .array(
      z.object({
        id: z.enum(questionIds),
        prompt: z.string(),
        followup: z.string(),
        skill: z.string(),
      }),
    )
    .refine(
      (items) =>
        items.length === 0 || (items.length === 5 && new Set(items.map((q) => q.id)).size === 5),
    )
    .default([]),
  custom_questions: z
    .record(z.string(), z.object({ prompt: z.string(), hint: z.string(), quote: z.string() }))
    .default({}),
  coaching: z
    .record(z.string(), z.object({ prompt: z.string(), hint: z.string(), quote: z.string() }))
    .default({}),
  role_context: z.string().max(interviewRoleContextLimit).default(""),
  practice: z.record(z.string(), practiceEntrySchema).default({}),
  id: z.uuid(),
  locale: interviewLocale,
  level: z.enum(["junior", "mid", "senior"]),
  weekly_hours: z.number(),
  revision: z.number().int().positive(),
  state: z.enum(["active", "sealed", "generating", "completed"]),
  answers: answersSchema,
  report: savedReportSchema.nullable(),
  error_code: z.string().nullable(),
  attempts: z.number().int(),
  retake_of: z.uuid().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
  lease_until: z.string().nullable(),
});
export type InterviewSession = z.infer<typeof sessionSchema>;
