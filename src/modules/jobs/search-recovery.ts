import { englishSearchTopic } from "../skills/search-topics";
import { otherPathMentions, type PathMention } from "./path-mentions";
import { searchTermsAsFilters } from "./search-terms";
import { querySchema, type JobQuery, type PublishedJob } from "./model";
import type { CatalogClient } from "./ports";
import {
  hasRecentSourceValidation,
  hasUsablePublicSource,
  headlineEmployerCheck,
} from "./source-checks";

const relaxedFilters = ["level", "q", "specialization", "track", "location", "workplace"] as const;
type RelaxedFilter = (typeof relaxedFilters)[number];

export function widerJobSearch(query?: JobQuery) {
  return querySchema.parse({
    sort: "newest",
    freshness: query?.freshness ?? "recent-validation",
    requiredSkill: query?.requiredSkill,
    preferredSkill: query?.preferredSkill,
    salaryDisclosure: query?.salaryDisclosure,
    workAuthorizationDisclosure: query?.workAuthorizationDisclosure,
    limit: 6,
  });
}

export type JobSearchSuggestion =
  | { kind: "related-path"; query: JobQuery; jobs: PublishedJob[]; mentions: PathMention[] }
  | { kind: "relaxed"; filter: RelaxedFilter; query: JobQuery; jobs: PublishedJob[] }
  | { kind: "structured"; query: JobQuery; jobs: PublishedJob[] }
  | { kind: "topic"; query: JobQuery; jobs: PublishedJob[] }
  | { kind: "keyword"; removed: string; query: JobQuery; jobs: PublishedJob[] }
  | { kind: "preferred-skill"; query: JobQuery; jobs: PublishedJob[] }
  | { kind: "other-required-skill"; skill: string; query: JobQuery; jobs: PublishedJob[] }
  | { kind: "source-verified"; query: JobQuery; jobs: PublishedJob[] }
  | { kind: "without-verification"; query: JobQuery; jobs: PublishedJob[] }
  | { kind: "recent"; query: JobQuery; jobs: PublishedJob[] };

export async function suggestJobSearch(
  catalog: Pick<CatalogClient, "list">,
  query: JobQuery | undefined,
  signal: AbortSignal,
  missing?: ReadonlySet<string>,
): Promise<JobSearchSuggestion | null> {
  // An empty unfiltered catalog cannot yield a narrower, recently validated match.
  // A missing public role has no query and can still offer the catalog preview.
  if (
    signal.aborted ||
    (query &&
      !query.requiredSkill &&
      !query.preferredSkill &&
      !query.freshness &&
      !relaxedFilters.some((field) => query[field]))
  )
    return null;
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(5_000)]);
  let lookupFailed = false;
  const preview = async (candidate: JobQuery, maximum = 3) => {
    // A failed request gives us no evidence to widen the search. Let other
    // in-flight previews finish, but don't dispatch more during navigation.
    if (lookupFailed || deadline.aborted) return [];
    try {
      const page = await catalog.list(candidate, deadline);
      if (deadline.aborted) return [];
      const now = Date.now();
      return page.data
        .filter(
          (job) =>
            !missing?.has(job.versionId) &&
            headlineEmployerCheck(job.sources)?.status !== "not-listed",
        )
        .filter((job) =>
          candidate.freshness
            ? (!job.expiresAt || Date.parse(job.expiresAt) > now) &&
              hasRecentSourceValidation(
                job.sources,
                now,
                candidate.freshness === "employer-confirmed",
              )
            : hasUsablePublicSource(job, now),
        )
        .slice(0, maximum);
    } catch {
      lookupFailed = true;
      return [];
    }
  };

  const structured = query && searchTermsAsFilters(query);
  if (structured) {
    const jobs = await preview({ ...structured, limit: 6 });
    if (deadline.aborted) return null;
    if (jobs.length) return { kind: "structured", query: structured, jobs };
  }

  // A topic suggestion keeps every filter intact, including employer verification.
  const topic = englishSearchTopic(query?.q);
  if (query && topic && !deadline.aborted) {
    const adjusted = querySchema.parse({ ...query, q: topic, cursor: undefined });
    const jobs = await preview({ ...adjusted, limit: 6 });
    if (deadline.aborted) return null;
    if (jobs.length) return { kind: "topic", query: adjusted, jobs };
  }

  if (query?.freshness === "employer-confirmed" && !deadline.aborted) {
    const adjusted = querySchema.parse({
      ...query,
      freshness: "recent-validation",
      cursor: undefined,
      limit: 6,
    });
    const jobs = await preview(adjusted);
    if (deadline.aborted) return null;
    if (jobs.length) return { kind: "source-verified", query: adjusted, jobs };
  }

  const terms = [...new Set(query?.q.split(" ").filter(Boolean))];
  if (query && terms.length > 1) {
    // Favor retaining the beginning of the search and bound work for long queries.
    const candidates =
      terms.length <= 6
        ? terms.map((_, index) => index).reverse()
        : [terms.length - 1, terms.length - 2, terms.length - 3, 2, 1, 0];
    for (let start = 0; start < candidates.length && !deadline.aborted; start += 3) {
      const suggestions = await Promise.all(
        candidates.slice(start, start + 3).map(async (index) => {
          const adjusted = querySchema.parse({
            ...query,
            q: terms.filter((_, position) => index !== position).join(" "),
            cursor: undefined,
            limit: 6,
          });
          return {
            kind: "keyword" as const,
            removed: terms[index],
            query: adjusted,
            jobs: await preview(adjusted),
          };
        }),
      );
      const useful = suggestions.find((candidate) => candidate.jobs.length > 0);
      if (useful && !signal.aborted) return useful;
    }
  }
  if (deadline.aborted) return null;
  if (query?.requiredSkill) {
    const alternate = querySchema.parse({
      ...query,
      requiredSkill: undefined,
      preferredSkill: query.requiredSkill,
      cursor: undefined,
      limit: 6,
    });
    const jobs = await preview(alternate);
    if (signal.aborted) return null;
    if (jobs.length) return { kind: "preferred-skill", query: alternate, jobs };
  }
  if (query?.requiredSkill && query.location && !deadline.aborted) {
    const sameLocation = querySchema.parse({
      ...query,
      requiredSkill: undefined,
      cursor: undefined,
      limit: 20,
    });
    const matches = new Map<string, PublishedJob[]>();
    for (const job of await preview(sameLocation, 20)) {
      const required = new Set(
        job.requirements.filter((row) => row.priority === "mandatory").flatMap((row) => row.skills),
      );
      // A wider page can contain a matching skill farther down than the original results.
      if (required.has(query.requiredSkill)) continue;
      for (const skill of required) {
        const jobs = matches.get(skill);
        if (jobs) jobs.push(job);
        else matches.set(skill, [job]);
      }
    }
    const best = [...matches].sort(
      ([a, first], [b, second]) => second.length - first.length || a.localeCompare(b),
    )[0];
    if (best && !signal.aborted) {
      const [skill, jobs] = best;
      return {
        kind: "other-required-skill",
        skill,
        query: querySchema.parse({ ...query, requiredSkill: skill, cursor: undefined, limit: 6 }),
        jobs: jobs.slice(0, 3),
      };
    }
  }
  if (query) {
    const filters = relaxedFilters.filter((field) => Boolean(query[field]));
    for (let start = 0; start < filters.length && !deadline.aborted; start += 3) {
      const suggestions = await Promise.all(
        filters.slice(start, start + 3).map(async (filter) => {
          // Reuse the existing relaxed search. Keep every other constraint,
          // including the selected verification and disclosure filters.
          const path = filter === "specialization" ? query.specialization : undefined;
          const adjusted = querySchema.parse({
            ...query,
            [filter]: undefined,
            cursor: undefined,
            limit: path ? 20 : 6,
          });
          const jobs = await preview(adjusted, path ? 20 : 3);
          if (path) {
            const mentions = otherPathMentions(path, jobs);
            if (mentions.length)
              return {
                kind: "related-path" as const,
                query: adjusted,
                jobs: mentions.map(({ job }) => job),
                mentions,
              };
          }
          return {
            kind: "relaxed" as const,
            filter,
            query: adjusted,
            jobs: jobs.slice(0, 3),
          };
        }),
      );
      const useful = suggestions.find((candidate) => candidate.jobs.length > 0);
      if (useful && !signal.aborted) return useful;
    }
  }
  if (deadline.aborted) return null;
  // Keep the user's geography, skill and disclosure criteria together. This is a
  // separate preview only. Applying a less restrictive search requires a click.
  if (query?.freshness) {
    const alternative = querySchema.parse({
      ...query,
      freshness: undefined,
      cursor: undefined,
      limit: 6,
    });
    const jobs = await preview(alternative);
    if (deadline.aborted) return null;
    if (jobs.length) return { kind: "without-verification", query: alternative, jobs };
  }
  const adjusted = widerJobSearch(query);
  const jobs = await preview(adjusted);
  return jobs.length && !signal.aborted ? { kind: "recent", query: adjusted, jobs } : null;
}
