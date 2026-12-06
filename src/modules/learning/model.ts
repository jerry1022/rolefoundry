import { z } from "zod";
import { skillIdSchema } from "../skills/model";
import { matchSnapshotSchema } from "../matching/model";
const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((value) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value));
export const resourceUrl = z
  .url()
  .max(2048)
  .refine((value) => {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.port;
  })
  .transform((value) => new URL(value).href);
const skills = z
  .array(skillIdSchema)
  .max(20)
  .refine((value) => new Set(value).size === value.length);
const ids = z
  .array(z.uuid().transform((value) => value.toLowerCase()))
  .max(20)
  .refine((value) => new Set(value).size === value.length);
export const courseFields = [
  "title",
  "url",
  "provider",
  "summary",
  "skills",
  "prerequisites",
  "duration",
  "practice",
  "language",
  "difficulty",
  "format",
  "availability",
] as const;
export const courseSourceSchema = z
  .object({
    providerId: skillIdSchema,
    name: text(160),
    publisher: text(200),
    authorizationBasis: text(2000),
    rightsSummary: text(500),
    allowedHosts: z.array(text(253)).min(1).max(20),
    permittedFields: z
      .array(z.enum(courseFields))
      .length(12)
      .refine((value) => new Set(value).size === 12),
    isDemo: z.boolean(),
  })
  .strict();
export const courseDraftSchema = z
  .object({
    key: text(200),
    providerId: skillIdSchema,
    sourceId: z.uuid().transform((value) => value.toLowerCase()),
    title: text(200),
    url: resourceUrl,
    summary: text(2000),
    skills: skills.refine((value) => value.length > 0),
    prerequisiteSkills: skills,
    prerequisiteCourseIds: ids,
    language: text(60).nullable(),
    difficulty: z.enum(["Beginner", "Intermediate", "Advanced", "Unknown"]),
    format: text(60),
    officialMinutes: z.number().int().min(1).max(50000).nullable(),
    editorialMinutes: z.number().int().min(1).max(50000).nullable(),
    durationNote: text(1000),
    practice: z
      .object({
        prompt: text(1000),
        completionCriteria: text(1000),
        minutes: z.number().int().min(5).max(240),
      })
      .strict(),
  })
  .strict();
export type CourseDraft = z.infer<typeof courseDraftSchema>;
const courseTranslationLocale = z.enum(["zh-TW", "ja"]);
export type CourseTranslationLocale = z.infer<typeof courseTranslationLocale>;
export const courseTranslationLanguage = { "zh-TW": "zh-Hant", ja: "ja" } as const;
const translatedExercise = z.object({
  practicePrompt: z.string(),
  completionCriteria: z.string(),
  reviewedAt: z.string(),
});
const translatedCourse = translatedExercise.extend({ summary: z.string() });
export const courseSchema = courseDraftSchema.omit({ key: true, sourceId: true }).extend({
  id: z.uuid(),
  versionId: z.uuid(),
  version: z.number().int().positive(),
  providerName: z.string(),
  revision: z.number().int().positive(),
  availability: z.enum(["available", "uncertain", "retired"]),
  lastReviewedAt: z.string().nullable(),
  dictionaryVersion: z.number().int().positive(),
  source: z.object({
    id: z.uuid(),
    name: z.string(),
    publisher: z.string(),
    rightsSummary: z.string(),
    isDemo: z.boolean(),
  }),
  /** Reviewed translations of the published version's editorial text, keyed by locale. */
  translations: z
    .object({
      "zh-TW": translatedCourse.optional(),
      ja: translatedCourse.optional(),
    })
    .optional(),
});
export type LearningCourse = z.infer<typeof courseSchema>;

/** Administrator input: reviewed editorial text for one published course version. */
export const courseTranslationInputSchema = z
  .object({
    versionId: z.uuid(),
    locale: courseTranslationLocale,
    summary: text(2000),
    practicePrompt: text(1000),
    completionCriteria: text(1000),
    reviewNote: text(1000),
  })
  .strict();
export type CourseTranslationInput = z.infer<typeof courseTranslationInputSchema>;
export const courseTranslationRemovalSchema = z
  .object({ versionId: z.uuid(), locale: courseTranslationLocale, reason: text(1000) })
  .strict();
export type CourseTranslationRemoval = z.infer<typeof courseTranslationRemovalSchema>;

/**
 * Editorial text for the viewer's locale. Official titles are never translated because they
 * name the linked provider page.
 */
export function localizedCourseText(
  course: Pick<LearningCourse, "summary" | "practice" | "translations">,
  locale: string,
) {
  const reviewedLocale = locale === "zh-TW" || locale === "ja" ? locale : undefined;
  const translation = reviewedLocale && course.translations?.[reviewedLocale];
  return translation && reviewedLocale
    ? {
        summary: translation.summary,
        practicePrompt: translation.practicePrompt,
        completionCriteria: translation.completionCriteria,
        lang: courseTranslationLanguage[reviewedLocale],
        reviewedAt: translation.reviewedAt,
      }
    : {
        summary: course.summary,
        practicePrompt: course.practice.prompt,
        completionCriteria: course.practice.completionCriteria,
        lang: "en" as const,
        reviewedAt: null,
      };
}
export const coursePageSchema = z.object({
  data: z.array(courseSchema),
  nextCursor: z.string().nullable(),
  revision: z.number().int().nonnegative(),
  dictionaryVersion: z.number().int().positive(),
});
export type CoursePage = z.infer<typeof coursePageSchema>;
export const courseTimeOptions = ["practice-30", "course-120", "course-360"] as const;
export const courseQuerySchema = z
  .object({
    q: z
      .string()
      .trim()
      .max(200)
      .refine((value) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value))
      .transform((value) => value.normalize("NFKC").replace(/\s+/g, " ").toLowerCase())
      .pipe(z.string().max(200))
      .optional(),
    skill: skillIdSchema.optional(),
    difficulty: z.enum(["Beginner", "Intermediate", "Advanced", "Unknown"]).optional(),
    time: z.enum(courseTimeOptions).optional(),
    cursor: z.string().min(1).max(2048).optional(),
  })
  .strict();
export type CourseQuery = z.infer<typeof courseQuerySchema>;
export const planRequestSchema = z
  .object({
    jobId: z.uuid(),
    weeklyHours: z.number().min(0).max(80),
    durationOverrides: z
      .array(
        z
          .object({
            courseId: z.uuid().transform((value) => value.toLowerCase()),
            minutes: z.number().int().min(1).max(50000),
          })
          .strict(),
      )
      .max(100),
  })
  .strict()
  .refine(
    (value) =>
      new Set(value.durationOverrides.map((item) => item.courseId)).size ===
      value.durationOverrides.length,
  );
export type PlanRequest = z.infer<typeof planRequestSchema>;
export const learningSnapshotSchema = z
  .object({
    matching: matchSnapshotSchema,
    courseRevision: z.number().int().nonnegative(),
    progressRevision: z.number().int().nonnegative(),
    courses: z.array(courseSchema).max(200),
    completedCourseIds: z.array(z.uuid()),
    weeklyHours: z.number().min(0).max(80),
    durationOverrides: planRequestSchema.shape.durationOverrides,
  })
  .refine(
    (value) =>
      value.matching.jobs.length === 1 &&
      new Set(value.courses.map((course) => course.id)).size === value.courses.length &&
      value.durationOverrides.every((override) =>
        value.courses.some((course) => course.id === override.courseId),
      ),
  );
export type LearningSnapshot = z.infer<typeof learningSnapshotSchema>;
export const learningStepSchema = z
  .object({
    key: z.string().min(1).max(100),
    kind: z.enum(["course", "practice"]),
    courseId: z.uuid().nullable(),
    courseVersionId: z.uuid().nullable(),
    title: z.string(),
    skills: z.array(skillIdSchema),
    durationBasis: z.enum(["official", "editorial", "owner-estimate", "practice"]),
    studyMinutes: z.number().int().nonnegative(),
    practiceMinutes: z.number().int().nonnegative(),
    remainingMinutes: z.number().int().nonnegative(),
    scope: z.enum(["full-resource", "partial-resource", "practice-only"]),
    weeks: z.array(
      z.object({
        week: z.union([z.literal(1), z.literal(2)]),
        minutes: z.number().int().positive(),
      }),
    ),
    dependsOn: z.array(z.string()),
    practicePrompt: z.string(),
    completionCriteria: z.string(),
    notes: z.array(z.string()),
  })
  .strict();
export type LearningStep = z.infer<typeof learningStepSchema>;
export const learningOutputSchema = z
  .object({
    recipe: z.literal("learning-rules-v1"),
    matchingRecipe: z.literal("rules-v1"),
    budgetMinutes: z.number().int().nonnegative(),
    scheduledMinutes: z.number().int().nonnegative(),
    steps: z.array(learningStepSchema).max(40),
    issues: z.array(
      z.object({
        skillId: skillIdSchema.nullable(),
        kind: z.enum([
          "no-resource",
          "completed-needs-evidence",
          "blocked-prerequisite",
          "unknown-duration",
          "time-budget",
          "non-learning-gap",
        ]),
        reason: z.string(),
      }),
    ),
    limitations: z.array(z.string()),
  })
  .strict();
export type LearningOutput = z.infer<typeof learningOutputSchema>;
export interface LearningGapInput {
  recipe: "rules-v1";
  gaps: {
    skillId: string | null;
    kind: string;
    priority: "mandatory" | "preferred";
    reason: string;
  }[];
  supportedSkills: string[];
}
export const learningTaskSchema = z.object({
  planId: z.uuid(),
  taskId: z.uuid(),
  status: z.enum(["queued", "running", "succeeded", "failed"]),
});
export const courseProgressSchema = z.object({
  revision: z.number().int().nonnegative(),
  data: z.array(
    z.object({
      courseId: z.uuid(),
      courseVersionId: z.uuid(),
      title: z.string(),
      completed: z.boolean(),
      updatedAt: z.string(),
    }),
  ),
});
export type CourseProgress = z.infer<typeof courseProgressSchema>;
export const planSchema = z.object({
  id: z.uuid(),
  taskId: z.uuid().nullable(),
  jobId: z.uuid(),
  status: z.enum(["queued", "running", "failed", "succeeded", "invalidated"]),
  createdAt: z.string(),
  stale: z.boolean(),
  progressRevision: z.number().int().nonnegative(),
  weeklyHours: z.number(),
  output: learningOutputSchema.nullable(),
  steps: z.array(
    learningStepSchema.extend({
      id: z.uuid(),
      completed: z.boolean(),
      available: z.boolean(),
      url: resourceUrl.nullable(),
      /** Reviewed translation of the exact course version this step was planned from. */
      translations: z
        .object({
          "zh-TW": translatedExercise.optional(),
          ja: translatedExercise.optional(),
        })
        .optional(),
    }),
  ),
  practiceSubmissions: z.array(
    z.object({
      id: z.uuid(),
      stepId: z.uuid().nullable(),
      url: resourceUrl,
      summary: z.string(),
      createdAt: z.string(),
    }),
  ),
  nextCursor: z.string().nullable(),
});
export type LearningPlan = z.infer<typeof planSchema>;
export const planHistorySchema = z.object({
  // Owner metadata is supplied at the authenticated HTTP boundary.
  ownerId: z.uuid().optional(),
  data: z.array(
    z.object({
      id: z.uuid(),
      jobId: z.uuid(),
      status: z.enum(["queued", "running", "failed", "succeeded", "invalidated"]),
      createdAt: z.string(),
    }),
  ),
  nextCursor: z.string().nullable(),
});
export const courseBankSchema = z.object({
  providers: z.array(
    z.object({
      id: skillIdSchema,
      name: z.string(),
      allowedHosts: z.array(z.string()),
      pathPrefixes: z.array(z.string()),
      urlIdentity: z.enum(["path", "origin-path"]),
    }),
  ),
  sources: z.array(
    z.object({
      id: z.uuid(),
      providerId: skillIdSchema,
      name: z.string(),
      status: z.enum(["active", "revoked"]),
      authorizationBasis: z.string(),
      rightsSummary: z.string(),
    }),
  ),
  courses: z.array(
    courseDraftSchema.extend({
      id: z.uuid(),
      version: z.number().int().positive(),
      revision: z.number().int().positive(),
      stage: z.enum(["draft", "review", "published"]),
      retired: z.boolean(),
      publishedVersion: z.number().int().positive().nullable(),
    }),
  ),
});
