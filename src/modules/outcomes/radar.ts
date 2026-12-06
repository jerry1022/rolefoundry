import { z } from "zod";
import { locationMatches } from "../jobs/location";
import { hasRecentSourceValidation } from "../jobs/source-checks";
export { locationMatches } from "../jobs/location";
import { jobLevels, workplaces, type PublishedJob } from "../jobs/model";
import type { CatalogClient } from "../jobs/ports";
import { tracks } from "../skills/catalog";

const text = z
  .string()
  .trim()
  .max(200)
  .refine((v) => !/[\u0000-\u001f\u007f]/.test(v));
export const radarPreferencesSchema = z
  .object({
    query: text,
    track: z.union([z.literal(""), z.enum(tracks)]),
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
  .strict();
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
): RadarCheck[] {
  const checks: RadarCheck[] = [];
  const add = (field: RadarField, result: boolean | null) =>
    checks.push({ field, status: result === null ? "unknown" : result ? "match" : "conflict" });
  if (p.track) add("track", job.track === p.track);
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
function matchingRadarJobs(jobs: readonly PublishedJob[], p: RadarPreferences, now: number) {
  const terms = normalize(p.query).split(" ").filter(Boolean);
  return jobs
    .filter(
      (job) =>
        job.sources.some((s) => !s.isDemo) && (!job.expiresAt || Date.parse(job.expiresAt) > now),
    )
    .map((job) => ({ job, checks: radarChecks(job, p, now) }))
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
) {
  return matchingRadarJobs(jobs, preferences, now).length;
}

export function shortlistJobs(
  jobs: readonly PublishedJob[],
  preferences: RadarPreferences,
  now = Date.now(),
) {
  return matchingRadarJobs(jobs, preferences, now).sort(
    (a, b) =>
      a.checks.filter((c) => c.status === "unknown").length -
        b.checks.filter((c) => c.status === "unknown").length ||
      Date.parse(b.job.publishedAt) - Date.parse(a.job.publishedAt) ||
      a.job.id.localeCompare(b.job.id),
  );
}
/** Bounded, revision-consistent catalog scan. Never describe a truncated scan as the full market. */
export async function loadRadarCatalog(
  catalog: Pick<CatalogClient, "list">,
  signal: AbortSignal,
  employerOnly = false,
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
        ...(employerOnly ? { freshness: "employer-confirmed", sort: "newest" } : {}),
      },
      signal,
    );
    if (signal.aborted) throw new Error("aborted");
    if (employerOnly && result.appliedFilters.freshness !== "employer-confirmed")
      throw new Error("The catalog did not apply the requested employer filter.");
    if (revision !== undefined && result.revision !== revision) throw new Error("catalog changed");
    revision = result.revision;
    for (const job of result.data) jobs.set(job.id, job);
    if (!result.nextCursor) return { jobs: [...jobs.values()], truncated: false, revision };
    if (cursors.has(result.nextCursor)) throw new Error("repeated catalog cursor");
    cursors.add(result.nextCursor);
    cursor = result.nextCursor;
  }
  return { jobs: [...jobs.values()], truncated: true, revision: revision! };
}
