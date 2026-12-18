import { z } from "zod";
import { remoteOkDisplay, isRemoteOkListing } from "./remoteok-text";
import { jobSourceSchema, publishedJobFields } from "./model";
import { skillIdSchema } from "../skills/model";

// A public projection. Omit descriptions, compensation amounts and source details
// unrelated to freshness, eligibility or a user-initiated employer check.
const candidate = publishedJobFields
  .pick({
    id: true,
    versionId: true,
    publishedAt: true,
    expiresAt: true,
    company: true,
    title: true,
    specialization: true,
    location: true,
    workplace: true,
  })
  .extend({
    salaryDisclosed: z.boolean(),
    translatedTitle: publishedJobFields.shape.title.optional(),
    required: z.array(
      z
        .object({
          skill: skillIdSchema,
          index: z.number().int().nonnegative(),
          en: z.string().optional(),
          zh: z.string().optional(),
        })
        .strict(),
    ),
    sources: z
      .array(
        jobSourceSchema
          .pick({
            id: true,
            url: true,
            isDemo: true,
            freshness: true,
            lastValidatedAt: true,
            employerCheck: true,
          })
          .strict(),
      )
      .min(1),
  })
  .strict()
  .transform((job) =>
    isRemoteOkListing(job.sources)
      ? {
          ...job,
          title: remoteOkDisplay(job.title),
          company: remoteOkDisplay(job.company),
          location: job.location && remoteOkDisplay(job.location),
          required: job.required.map((entry) =>
            entry.en ? { ...entry, en: remoteOkDisplay(entry.en) } : entry,
          ),
        }
      : job,
  );

export const companySnapshotSchema = z
  .object({
    data: z
      .array(candidate)
      .max(300)
      .refine((rows) => new Set(rows.map((job) => job.id)).size === rows.length),
    partial: z.boolean(),
  })
  .strict();
export type CompanySnapshot = z.infer<typeof companySnapshotSchema>;
export type CompanyCandidate = CompanySnapshot["data"][number];
