import { z } from "zod";
import { publicEmployerCheckSchema } from "../jobs/employer-posting";
export const applicationStages = ["Saved", "Applied", "Interview", "Offer", "Closed"] as const;
export const stageSchema = z.enum(applicationStages);
export const uuid = z.uuid().transform((value) => value.toLowerCase());
export const revisionSchema = z.number().int().positive();
const text = (maximum: number) =>
  z
    .string()
    .max(maximum)
    .refine((value) => value.length <= maximum)
    .refine((value) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value));
const timestamp = z.iso.datetime({ offset: true });
export const applicationSearchSchema = z
  .object({
    q: text(200)
      .transform((value) => value.normalize("NFKC").trim().replace(/\s+/gu, " "))
      .pipe(z.string().max(200))
      .optional(),
    stage: stageSchema.optional(),
  })
  .strict();
export type ApplicationSearch = z.infer<typeof applicationSearchSchema>;
export const trackSchema = z.object({ jobId: uuid }).strict();
export const trackShortlistSchema = z
  .object({
    jobIds: z
      .array(uuid)
      .min(2)
      .max(3)
      .refine((ids) => new Set(ids).size === ids.length),
  })
  .strict();
export const trackedShortlistSchema = z
  .array(
    z.discriminatedUnion("state", [
      z.object({
        jobId: uuid,
        state: z.literal("tracked"),
        applicationId: uuid,
        stage: stageSchema,
      }),
      z.object({ jobId: uuid, state: z.enum(["unavailable", "limit", "retry"]) }),
    ]),
  )
  .min(2)
  .max(3);
export type TrackedShortlist = z.infer<typeof trackedShortlistSchema>;
export const externalUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine((v) => !/[\\\s]/u.test(v))
  .pipe(z.url())
  .refine((v) => {
    try {
      const u = new URL(v);
      return (
        u.protocol === "https:" &&
        u.port !== "0" &&
        !u.username &&
        !u.password &&
        /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i.test(u.hostname)
      );
    } catch {
      return false;
    }
  })
  .transform((v) => new URL(v).href);
export const externalTrackSchema = z
  .object({
    title: text(200).trim().min(1),
    company: text(200).trim().min(1),
    externalUrl: externalUrlSchema.nullable(),
  })
  .strict();
export type ExternalTrackInput = z.infer<typeof externalTrackSchema>;

export const editSchema = z
  .object({
    expectedRevision: revisionSchema,
    stage: stageSchema,
    note: text(4000),
    resumeVersionId: uuid.nullable(),
    confirmationReference: text(300).nullable(),
    workSampleUrl: externalUrlSchema.nullable().optional(),
  })
  .strict();
export const expectedSchema = z.object({ expectedRevision: revisionSchema }).strict();
export const followUpSchema = z
  .object({
    expectedRevision: revisionSchema,
    title: text(200).trim().min(1),
    dueAt: timestamp.refine((value) => {
      const year = new Date(value).getUTCFullYear();
      return year >= 2000 && year <= 2100;
    }),
  })
  .strict();
export const followUpEditSchema = followUpSchema.extend({ completed: z.boolean() }).strict();
export const sourceSchema = z.object({
  id: uuid,
  name: z.string(),
  publisher: z.string(),
  url: z.url().refine((value) => new URL(value).protocol === "https:"),
  isDemo: z.boolean(),
  available: z.boolean(),
  freshness: z.enum(["current", "uncertain", "closed"]),
  employerCheck: publicEmployerCheckSchema.optional(),
});
export const resumeReferenceSchema = z.object({
  id: uuid,
  documentId: uuid,
  version: revisionSchema,
  filename: z.string(),
  createdAt: timestamp,
});
export const followUpRecordSchema = z.object({
  id: uuid,
  title: z.string(),
  dueAt: timestamp,
  completed: z.boolean(),
  createdAt: timestamp,
});
const studyBudgetSchema = z.union([z.literal(30), z.literal(60), z.literal(90)]);
const studyExerciseKeySchema = z
  .string()
  .regex(/^[0-9a-f-]{36}:[0-9]{1,3}:(?:[0-9a-f-]{36}|practice):[a-z0-9-]{1,40}$/);
const applicationStudySchema = z.object({
  budgetMinutes: studyBudgetSchema,
  completedExercises: z.array(studyExerciseKeySchema).max(50),
});
export type ApplicationStudy = z.infer<typeof applicationStudySchema>;
export const applicationStudyUpdateSchema = z.union([
  z.object({ budgetMinutes: studyBudgetSchema }).strict(),
  z.object({ exerciseKey: studyExerciseKeySchema, completed: z.boolean() }).strict(),
]);
export type ApplicationStudyUpdate = z.infer<typeof applicationStudyUpdateSchema>;

const applicationInterviewLinksSchema = z.object({
  inProgressId: uuid.nullable(),
  reportId: uuid.nullable(),
});
export type ApplicationInterviewLinks = z.infer<typeof applicationInterviewLinksSchema>;
export const applicationSchema = z
  .object({
    id: uuid,
    ownerId: uuid,
    revision: revisionSchema,
    cycle: revisionSchema,
    targetKind: z.enum(["catalog", "external"]).default("catalog"),
    jobId: uuid.nullable(),
    jobVersionId: uuid.nullable(),
    externalUrl: externalUrlSchema.nullable().default(null),
    title: z.string(),
    company: z.string(),
    sources: z.array(sourceSchema),
    available: z.boolean(),
    stage: stageSchema,
    note: z.string(),
    confirmationReference: z.string().nullable(),
    workSampleUrl: externalUrlSchema.nullable().default(null),
    interviewLinks: applicationInterviewLinksSchema.optional(),
    studyProgress: applicationStudySchema.optional(),
    resume: resumeReferenceSchema.nullable(),
    followUps: z.array(followUpRecordSchema).max(50),
    createdAt: timestamp,
    updatedAt: timestamp,
  })
  .refine((v) =>
    v.targetKind === "external"
      ? v.jobId === null && v.jobVersionId === null && v.sources.length === 0 && !v.available
      : v.jobId !== null && v.jobVersionId !== null && v.externalUrl === null,
  );
export const eventSchema = z.object({
  id: z.string(),
  revision: revisionSchema,
  kind: z.enum(["tracked", "stage", "edited", "follow-up", "resume-removed"]),
  previousStage: stageSchema.nullable(),
  stage: stageSchema,
  actorId: uuid,
  confirmationReference: z.string().nullable(),
  createdAt: timestamp,
});
export const applicationPageSchema = z.object({
  ownerId: uuid,
  data: z.array(applicationSchema),
  nextCursor: z.string().nullable(),
});
export const eventPageSchema = z.object({
  data: z.array(eventSchema),
  nextCursor: z.string().nullable(),
});
export const resumeChoicePageSchema = z.object({
  data: z.array(resumeReferenceSchema),
  nextCursor: z.string().nullable(),
});
export type ResumeChoicePage = z.infer<typeof resumeChoicePageSchema>;
export type Application = z.infer<typeof applicationSchema>;
export type ApplicationEvent = z.infer<typeof eventSchema>;
export type ApplicationPage = z.infer<typeof applicationPageSchema>;
export type EventPage = z.infer<typeof eventPageSchema>;
export type TrackInput = z.infer<typeof trackSchema>;
export type EditInput = z.infer<typeof editSchema>;
export type FollowUpInput = z.infer<typeof followUpSchema>;
export type FollowUpEdit = z.infer<typeof followUpEditSchema>;
