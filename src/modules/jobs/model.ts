import { z } from "zod";
import { remoteOkDisplay, isRemoteOkListing } from "./remoteok-text";
import { experienceFloor } from "./experience";
import { tracks } from "../skills/catalog";
import { skillIdSchema as skillSchema } from "../skills/model";
import { careerPathIds } from "./specializations";
import { publicEmployerCheckSchema } from "./employer-posting";
export const catalogText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((v) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v));
export const catalogUrl = z
  .url()
  .max(2048)
  .refine((v) => {
    const u = new URL(v);
    return u.protocol === "https:" && !u.username && !u.password;
  })
  .transform((v) => new URL(v).href);
export const jobLevels = ["Intern", "Entry", "Mid", "Senior", "Lead"] as const;
export const workplaces = ["Remote", "Hybrid", "On-site"] as const;
export const statuses = ["draft", "review", "published", "expired", "rejected"] as const;
export const publicationFields = [
  "title",
  "company",
  "track",
  "specialization",
  "location",
  "workplace",
  "level",
  "salary",
  "summary",
  "responsibilities",
  "requirements",
  "conditions",
] as const;
export const salarySchema = z
  .object({
    min: z.number().positive().nullable(),
    max: z.number().positive().nullable(),
    currency: z.string().regex(/^[A-Z]{3}$/),
    interval: z.enum(["hour", "month", "year"]),
  })
  .strict()
  .refine(
    (v) =>
      (v.min !== null || v.max !== null) && (v.min === null || v.max === null || v.min <= v.max),
  );
export const requirementSchema = z
  .object({
    text: catalogText(1000).min(1),
    priority: z.enum(["mandatory", "preferred"]),
    skills: z
      .array(skillSchema)
      .max(9)
      .refine((v) => new Set(v).size === v.length),
  })
  .strict();
export const jobDraftSchema = z
  .object({
    canonicalKey: catalogText(200).min(1),
    company: catalogText(200).min(1),
    title: catalogText(200).min(1),
    track: z.enum(tracks),
    specialization: z.enum(careerPathIds),
    location: catalogText(200).nullable(),
    workplace: z.enum(workplaces).nullable(),
    level: z.enum(jobLevels).nullable(),
    salary: salarySchema.nullable(),
    summary: catalogText(3000).min(1),
    responsibilities: z.array(catalogText(1000).min(1)).max(15),
    requirements: z.array(requirementSchema).min(1).max(20),
    conditions: z
      .object({
        workAuthorization: catalogText(500).nullable(),
        education: catalogText(500).nullable(),
        experienceYears: z.number().min(0).max(80).nullable(),
      })
      .strict(),
    expiresAt: z.iso.datetime({ offset: true }).nullable(),
  })
  .strict();
export type JobDraft = z.infer<typeof jobDraftSchema>;
export const sourcePolicySchema = z
  .object({
    name: catalogText(160).min(1),
    publisher: catalogText(200).min(1),
    authorizationBasis: catalogText(2000).min(1),
    rightsSummary: catalogText(500).min(1),
    allowedHosts: z
      .array(z.string().regex(/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/))
      .min(1)
      .max(20),
    permittedFields: z
      .array(z.enum(publicationFields))
      .min(1)
      .max(12)
      .refine((v) => new Set(v).size === v.length),
    isDemo: z.boolean(),
  })
  .strict();
export type SourcePolicy = z.infer<typeof sourcePolicySchema>;
export const sourceLinkSchema = z
  .object({ sourceId: z.uuid(), externalId: catalogText(200).min(1), url: catalogUrl })
  .strict();
export const jobFreshnessSchema = z.enum(["recent-validation", "employer-confirmed"]);
export const querySchema = z
  .object({
    q: catalogText(200)
      .transform((v) => v.normalize("NFKC").replace(/\s+/g, " ").toLowerCase())
      .default(""),
    track: z.enum(tracks).optional(),
    requiredSkill: skillSchema.optional(),
    preferredSkill: skillSchema.optional(),
    specialization: z.enum(careerPathIds).optional(),
    workplace: z.enum(workplaces).optional(),
    location: catalogText(200).optional(),
    level: z.enum(jobLevels).optional(),
    sort: z.literal("newest").optional(),
    freshness: jobFreshnessSchema.optional(),
    salaryDisclosure: z.literal("stated").optional(),
    workAuthorizationDisclosure: z.literal("stated").optional(),
    limit: z.number().int().min(1).max(50).default(20),
    cursor: z.string().min(1).max(4096).optional(),
  })
  .strict()
  .refine((query) => !(query.requiredSkill && query.preferredSkill));
export type JobQuery = z.infer<typeof querySchema>;
export const jobSourceSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  publisher: z.string(),
  url: catalogUrl,
  rightsSummary: z.string(),
  isDemo: z.boolean(),
  freshness: z.enum(["current", "uncertain"]),
  firstSeenAt: z.string(),
  lastSeenAt: z.string(),
  lastValidatedAt: z.string().nullable(),
  employerCheck: publicEmployerCheckSchema.optional(),
});
export const publishedJobFields = jobDraftSchema.omit({ canonicalKey: true }).extend({
  id: z.uuid(),
  versionId: z.uuid(),
  version: z.number().int().positive(),
  revision: z.number().int().positive(),
  publishedAt: z.string(),
  sources: z.array(jobSourceSchema).min(1),
  dictionaryVersion: z.number().int().positive(),
  sourceDictionaryVersion: z.number().int().positive(),
  requirements: z.array(
    requirementSchema.extend({
      sourceSkills: z.array(skillSchema),
      skillLabels: z.record(z.string(), z.string()),
      skillLabelsZhTw: z.record(z.string(), z.string()).optional(),
    }),
  ),
  /** Reviewed translations of this exact version, keyed by locale. */
  translations: z
    .object({
      "zh-TW": z
        .object({
          title: z.string(),
          summary: z.string(),
          responsibilities: z.array(z.string()),
          reviewedAt: z.string(),
        })
        .optional(),
    })
    .optional(),
});
export const publishedJobSchema = publishedJobFields.transform((source) => {
  const job = isRemoteOkListing(source.sources)
    ? {
        ...source,
        title: remoteOkDisplay(source.title),
        company: remoteOkDisplay(source.company),
        location: source.location && remoteOkDisplay(source.location),
        summary: remoteOkDisplay(source.summary),
        responsibilities: source.responsibilities.map(remoteOkDisplay),
        requirements: source.requirements.map((row) => ({
          ...row,
          text: remoteOkDisplay(row.text),
        })),
      }
    : source;
  const experienceYears = experienceFloor(job);
  return experienceYears === job.conditions.experienceYears
    ? job
    : { ...job, conditions: { ...job.conditions, experienceYears } };
});
export type PublishedJob = z.infer<typeof publishedJobSchema>;

/** Locales with reviewed job translations; English is the published source text. */
export const jobTranslationLocales = ["zh-TW"] as const;
export type JobTranslationLocale = (typeof jobTranslationLocales)[number];
/** Administrator input: reviewed text for one exact job version. */
export const jobTranslationInputSchema = z
  .object({
    versionId: z.uuid(),
    locale: z.enum(jobTranslationLocales),
    title: catalogText(200).trim().min(1),
    summary: catalogText(3000).trim().min(1),
    responsibilities: z.array(catalogText(1000).trim().min(1)).max(15),
    reviewNote: catalogText(1000).trim().min(1),
  })
  .strict();
export type JobTranslationInput = z.infer<typeof jobTranslationInputSchema>;
export const jobTranslationRemovalSchema = jobTranslationInputSchema
  .pick({ versionId: true, locale: true })
  .extend({ reason: catalogText(1000).trim().min(1) })
  .strict();
export type JobTranslationRemoval = z.infer<typeof jobTranslationRemovalSchema>;

/**
 * Text to show for the viewer's locale. A reviewed translation replaces only the fields it
 * covers; the result says which language it is so the UI can set `lang`.
 */
export function localizedJobText(
  job: Pick<PublishedJob, "title" | "summary" | "responsibilities" | "translations">,
  locale: string,
) {
  const translation = locale === "zh-TW" ? job.translations?.["zh-TW"] : undefined;
  if (!translation || translation.responsibilities.length !== job.responsibilities.length)
    return {
      title: job.title,
      summary: job.summary,
      responsibilities: job.responsibilities,
      lang: "en" as const,
      reviewedAt: null,
    };
  return { ...translation, lang: "zh-Hant" as const };
}
export const catalogPageSchema = z.object({
  data: z.array(publishedJobSchema),
  nextCursor: z.string().nullable(),
  revision: z.number().int().nonnegative(),
  recipe: z.literal("lexical-v1"),
  appliedFilters: z.record(z.string(), z.unknown()),
  counts: z.record(z.string(), z.number().int().nonnegative()),
});
export type CatalogPage = z.infer<typeof catalogPageSchema>;
export const bookmarkSchema = z.object({
  jobId: z.uuid(),
  versionId: z.uuid(),
  title: z.string(),
  company: z.string(),
  sourceUrl: catalogUrl,
  savedAt: z.string(),
  available: z.boolean(),
  employerCheck: publicEmployerCheckSchema.optional(),
});
export type Bookmark = z.infer<typeof bookmarkSchema>;
export const bookmarkPageSchema = z.object({
  data: z.array(bookmarkSchema),
  nextCursor: z.string().nullable(),
  revision: z.number().int().nonnegative(),
});
export type BookmarkPage = z.infer<typeof bookmarkPageSchema>;
