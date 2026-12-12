import { z } from "zod";
import { locationMatches } from "../jobs/location";
import { hasRecentSourceValidation } from "../jobs/source-checks";
import { publishedSkillRequirementIndex } from "../jobs/requirement-focus";
export { locationMatches } from "../jobs/location";
import { jobLevels, workplaces, type PublishedJob } from "../jobs/model";
import type { CatalogClient } from "../jobs/ports";
import { tracks } from "../skills/catalog";
import { skillIdSchema } from "../skills/model";

const text = z
  .string()
  .trim()
  .max(200)
  .refine((v) => !/[\u0000-\u001f\u007f]/.test(v));
export const radarPreferencesSchema = z
  .object({
    query: text,
    track: z.union([z.literal(""), z.enum(tracks)]),
    requiredSkill: skillIdSchema.optional(),
    preferredSkill: skillIdSchema.optional(),
    workplaces: z
      .array(z.enum(workplaces))
      .max(3)
      .refine((v) => new Set(v).size === v.length),
    levels: z
      .array(z.enum(jobLevels))
      .max(5)
      .refine((v) => new Set(v).size === v.length),
    location: text,
    experienceYears: z.number().min(0).max(80).nullable(),
    minimumSalary: z.number().positive().max(1e9).nullable(),
    currency: z.string().regex(/^[A-Z]{3}$/),
    interval: z.enum(["hour", "month", "year"]),
    includeUnknown: z.boolean(),
    recentValidation: z.literal(true).optional(),
    employerConfirmed: z.literal(true).optional(),
    salaryDisclosed: z.literal(true).optional(),
    workAuthorizationStated: z.literal(true).optional(),
  })
  .strict()
  .refine((p) => !p.requiredSkill || !p.preferredSkill);
export type RadarPreferences = z.infer<typeof radarPreferencesSchema>;
export const emptyRadarPreferences: RadarPreferences = {
  query: "",
  track: "",
  workplaces: [],
  levels: [],
  location: "",
  experienceYears: null,
  minimumSalary: null,
  currency: "USD",
  interval: "year",
  includeUnknown: true,
};
export const radarSearchNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .refine((value) => !/[\u0000-\u001f\u007f]/.test(value));
export const radarSavedSearchSchema = z.object({
  id: z.uuid(),
  name: radarSearchNameSchema,
  preferences: radarPreferencesSchema,
});
export type RadarSavedSearch = z.infer<typeof radarSavedSearchSchema>;
export const radarSavedSearchLimit = 8;

export const radarStateSchema = z.object({
  ownerId: z.uuid(),
  revision: z.number().int().nonnegative(),
  preferences: radarPreferencesSchema.nullable(),
  lastReviewedAt: z.string().nullable(),
  savedSearches: z.array(radarSavedSearchSchema).max(radarSavedSearchLimit).optional(),
});
export type RadarState = z.infer<typeof radarStateSchema>;
export const radarChangeSchema = z.discriminatedUnion("operation", [
  z
    .object({
      operation: z.literal("save"),
      expectedRevision: z.number().int().nonnegative(),
      preferences: radarPreferencesSchema,
    })
    .strict(),
  z
    .object({ operation: z.literal("clear"), expectedRevision: z.number().int().nonnegative() })
    .strict(),
  z
    .object({ operation: z.literal("review"), expectedRevision: z.number().int().nonnegative() })
    .strict(),
  z
    .object({
      operation: z.literal("save-search"),
      expectedRevision: z.number().int().nonnegative(),
      searchId: z.uuid().nullable(),
      name: radarSearchNameSchema,
      preferences: radarPreferencesSchema,
    })
    .strict(),
  z
    .object({
      operation: z.literal("delete-search"),
      expectedRevision: z.number().int().nonnegative(),
      searchId: z.uuid(),
    })
    .strict(),
]);
export interface RadarClient {
  read(): Promise<RadarState>;
  change(input: z.infer<typeof radarChangeSchema>, expectedOwnerId?: string): Promise<RadarState>;
}
export type RadarField =
  | "track"
  | "required-skill"
  | "preferred-skill"
  | "workplace"
  | "level"
  | "location"
  | "experience"
  | "salary"
  | "source"
  | "employer"
  | "salary-disclosure"
  | "work-authorization";
export type RadarCheck = { field: RadarField; status: "match" | "conflict" | "unknown" };
const normalize = (v: string) =>
  v.normalize("NFKC").replace(/\s+/g, " ").trim().toLocaleLowerCase("en");
export function radarChecks(
  job: PublishedJob,
  p: RadarPreferences,
  now = Date.now(),
  skillAlreadyFiltered = false,
): RadarCheck[] {
  const checks: RadarCheck[] = [];
  const add = (field: RadarField, result: boolean | null) =>
    checks.push({ field, status: result === null ? "unknown" : result ? "match" : "conflict" });
  if (p.track) add("track", job.track === p.track);
  const { requiredSkill, preferredSkill } = p;
  if (requiredSkill)
    add(
      "required-skill",
      skillAlreadyFiltered ||
        publishedSkillRequirementIndex(job, requiredSkill, "mandatory") !== null,
    );
  if (preferredSkill)
    add(
      "preferred-skill",
      skillAlreadyFiltered ||
        publishedSkillRequirementIndex(job, preferredSkill, "preferred") !== null,
    );
  if (p.workplaces.length)
    add("workplace", job.workplace ? p.workplaces.includes(job.workplace) : null);
  if (p.levels.length) add("level", job.level ? p.levels.includes(job.level) : null);
  if (p.location)
    add(
      "location",
      job.location
        ? locationMatches(job.location, p.location) ||
            /^(anywhere|worldwide|global)$/i.test(job.location.trim())
        : null,
    );
  if (p.experienceYears !== null)
    add(
      "experience",
      job.conditions.experienceYears === null
        ? null
        : p.experienceYears >= job.conditions.experienceYears,
    );
  if (p.minimumSalary !== null) {
    const s = job.salary;
    add(
      "salary",
      !s || s.currency !== p.currency || s.interval !== p.interval
        ? null
        : s.min !== null && s.min >= p.minimumSalary
          ? true
          : s.max !== null && s.max < p.minimumSalary
            ? false
            : null,
    );
  }
  if (p.employerConfirmed) add("employer", hasRecentSourceValidation(job.sources, now, true));
  else if (p.recentValidation) add("source", hasRecentSourceValidation(job.sources, now));
  if (p.salaryDisclosed) add("salary-disclosure", job.salary !== null);
  if (p.workAuthorizationStated)
    add("work-authorization", !!job.conditions.workAuthorization?.trim());
  return checks;
}
function matchingRadarJobs(
  jobs: readonly PublishedJob[],
  p: RadarPreferences,
  now: number,
  skillAlreadyFiltered = false,
) {
  const terms = normalize(p.query).split(" ").filter(Boolean);
  return jobs
    .filter(
      (job) =>
        job.sources.some((s) => !s.isDemo) && (!job.expiresAt || Date.parse(job.expiresAt) > now),
    )
    .map((job) => ({ job, checks: radarChecks(job, p, now, skillAlreadyFiltered) }))
    .filter(({ job, checks }) => {
      const haystack = normalize(
        [
          job.title,
          job.company,
          job.summary,
          job.conditions.workAuthorization,
          job.conditions.education,
          ...job.requirements.map((r) => r.text),
        ].join(" "),
      );
      return (
        terms.every((term) => haystack.includes(term)) &&
        !checks.some(
          (c) => c.status === "conflict" || (!p.includeUnknown && c.status === "unknown"),
        )
      );
    });
}

export function countRadarMatches(
  jobs: readonly PublishedJob[],
  preferences: RadarPreferences,
  now: number,
  skillAlreadyFiltered = false,
) {
  return matchingRadarJobs(jobs, preferences, now, skillAlreadyFiltered).length;
}

export function shortlistJobs(
  jobs: readonly PublishedJob[],
  preferences: RadarPreferences,
  now = Date.now(),
  skillAlreadyFiltered = false,
) {
  return matchingRadarJobs(jobs, preferences, now, skillAlreadyFiltered).sort(
    (a, b) =>
      a.checks.filter((c) => c.status === "unknown").length -
        b.checks.filter((c) => c.status === "unknown").length ||
      Date.parse(b.job.publishedAt) - Date.parse(a.job.publishedAt) ||
      a.job.id.localeCompare(b.job.id),
  );
}
export type RadarScanFilters = Pick<
  RadarPreferences,
  "employerConfirmed" | "requiredSkill" | "preferredSkill"
>;

export function radarScanKey({
  employerConfirmed,
  requiredSkill,
  preferredSkill,
}: RadarScanFilters) {
  return JSON.stringify([employerConfirmed ?? false, requiredSkill ?? "", preferredSkill ?? ""]);
}

class CatalogRevisionChanged extends Error {}

/** A publication during pagination invalidates every page. Start once more from
 * page one, keeping the requested filters and cancellation signal. */
export async function refreshRadarCatalog(
  catalog: Pick<CatalogClient, "list">,
  signal: AbortSignal,
  filters: RadarScanFilters = {},
) {
  signal.throwIfAborted();
  try {
    return await loadRadarCatalog(catalog, signal, filters);
  } catch (error) {
    if (!(error instanceof CatalogRevisionChanged)) throw error;
    signal.throwIfAborted();
    return loadRadarCatalog(catalog, signal, filters);
  }
}

/** Bounded, revision-consistent catalog scan. Apply selective criteria before the scan cap. */
export async function loadRadarCatalog(
  catalog: Pick<CatalogClient, "list">,
  signal: AbortSignal,
  { employerConfirmed, requiredSkill, preferredSkill }: RadarScanFilters = {},
) {
  const jobs = new Map<string, PublishedJob>(),
    cursors = new Set<string>();
  let cursor: string | undefined, revision: number | undefined;
  for (let page = 0; page < 10; page++) {
    const result = await catalog.list(
      {
        q: "",
        limit: 50,
        ...(cursor ? { cursor } : {}),
        ...(employerConfirmed ? { freshness: "employer-confirmed", sort: "newest" } : {}),
        ...(requiredSkill ? { requiredSkill } : {}),
        ...(preferredSkill ? { preferredSkill } : {}),
      },
      signal,
    );
    if (signal.aborted) throw new Error("aborted");
    if (employerConfirmed && result.appliedFilters.freshness !== "employer-confirmed")
      throw new Error("The catalog did not apply the requested employer filter.");
    if (
      requiredSkill !== result.appliedFilters.requiredSkill ||
      preferredSkill !== result.appliedFilters.preferredSkill
    )
      throw new Error("The catalog did not apply the requested skill filter.");
    if (revision !== undefined && result.revision !== revision)
      throw new CatalogRevisionChanged("catalog changed");
    revision = result.revision;
    for (const job of result.data) jobs.set(job.id, job);
    if (!result.nextCursor) return { jobs: [...jobs.values()], truncated: false, revision };
    if (cursors.has(result.nextCursor)) throw new Error("repeated catalog cursor");
    cursors.add(result.nextCursor);
    cursor = result.nextCursor;
  }
  return { jobs: [...jobs.values()], truncated: true, revision: revision! };
}
