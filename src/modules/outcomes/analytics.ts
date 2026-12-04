import { z } from "zod";
export const applicationChannels = [
  "unknown",
  "company",
  "job-board",
  "referral",
  "recruiter",
  "event",
  "other",
] as const;
export const attributionSchema = z
  .object({
    expectedRevision: z.number().int().nonnegative(),
    channel: z.enum(applicationChannels),
    reply: z.enum(["unknown", "received", "not-yet"]),
    resumeVersionId: z.uuid().nullable(),
  })
  .strict();
export type OutcomeAttribution = z.infer<typeof attributionSchema>;
export const outcomeRowSchema = z
  .object({
    id: z.uuid(),
    title: z.string(),
    company: z.string(),
    cycle: z.number().int().positive(),
    appliedAt: z.string().nullable(),
    interview: z.boolean(),
    offer: z.boolean(),
    attribution: attributionSchema,
    resume: z
      .object({ id: z.uuid(), version: z.number().int().positive(), filename: z.string() })
      .nullable(),
  })
  .strict();
export type OutcomeRow = z.infer<typeof outcomeRowSchema>;
export const outcomePageSchema = z
  .object({ ownerId: z.uuid(), data: z.array(outcomeRowSchema).max(500) })
  .strict();
export type OutcomePage = z.infer<typeof outcomePageSchema>;
export type Cohort = {
  total: number;
  replies: number;
  replyKnown: number;
  interviews: number;
  offers: number;
};
export const minimumOutcomeSample = 10;
/** Counts retained application cycles, not people or model predictions. */
export function summarizeOutcomes(rows: readonly OutcomeRow[]) {
  const cohort = rows.filter((row) => row.appliedAt !== null);
  const summarize = (values: readonly OutcomeRow[]): Cohort => ({
    total: values.length,
    replies: values.filter((r) => r.attribution.reply === "received").length,
    replyKnown: values.filter((r) => r.attribution.reply !== "unknown").length,
    interviews: values.filter((r) => r.interview).length,
    offers: values.filter((r) => r.offer).length,
  });
  const channels = applicationChannels.map((channel) => ({
    channel,
    ...summarize(cohort.filter((r) => r.attribution.channel === channel)),
  }));
  const resumeIds = [...new Set(cohort.map((r) => r.resume?.id ?? null))];
  return {
    summary: summarize(cohort),
    excluded: rows.length - cohort.length,
    channels,
    resumes: resumeIds.map((id) => ({
      id,
      resume: cohort.find((r) => (r.resume?.id ?? null) === id)?.resume ?? null,
      ...summarize(cohort.filter((r) => (r.resume?.id ?? null) === id)),
    })),
  };
}
