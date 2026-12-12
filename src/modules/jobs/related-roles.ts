import { comparisonJob } from "./comparison";
import { querySchema, type PublishedJob } from "./model";
import {
  hasRecentSourceValidation,
  hasUsablePublicSource,
  headlineEmployerCheck,
} from "./source-checks";

export function relatedRoleQueries(job: PublishedJob) {
  const skills = comparisonJob(job).requiredSkills.slice(0, 2);
  return [
    { specialization: job.specialization },
    ...skills.map(({ skill }) => ({ requiredSkill: skill })),
  ].map((filter) => querySchema.parse({ ...filter, sort: "newest", limit: 12 }));
}

/** Only shared mandatory skills count. A specialization alone is a separate fallback. */
export function relatedRoles(source: PublishedJob, candidates: PublishedJob[], now: number) {
  const original = new Set(comparisonJob(source).requiredSkills.map(({ skill }) => skill));
  const urls = new Set(source.sources.filter((s) => !s.isDemo).map((s) => s.url));
  const unique = new Map<string, PublishedJob>();
  for (const item of candidates) {
    if (item.id === source.id || item.sources.some((s) => s.isDemo || urls.has(s.url))) continue;
    const existing = unique.get(item.id);
    if (!existing || item.revision > existing.revision) unique.set(item.id, item);
  }
  const results = [...unique.values()].flatMap((job) => {
    if (
      !hasUsablePublicSource(job, now) ||
      headlineEmployerCheck(job.sources)?.status === "not-listed"
    )
      return [];
    const samePath = job.specialization === source.specialization;
    const skills = comparisonJob(job).requiredSkills;
    const shared = skills.filter(({ skill }) => original.has(skill));
    if (!shared.length && !samePath) return [];
    return [
      {
        job,
        shared,
        other: skills.filter(({ skill }) => !original.has(skill)),
        samePath,
        sameLocation: Boolean(source.location && job.location === source.location),
        recent: hasRecentSourceValidation(job.sources, now),
      },
    ];
  });
  results.sort(
    (a, b) =>
      Number(b.shared.length > 0) - Number(a.shared.length > 0) ||
      Number(b.recent) - Number(a.recent) ||
      b.shared.length - a.shared.length ||
      Number(b.samePath) - Number(a.samePath) ||
      Number(b.sameLocation) - Number(a.sameLocation) ||
      b.job.publishedAt.localeCompare(a.job.publishedAt) ||
      a.job.id.localeCompare(b.job.id),
  );
  const seen = new Set<string>();
  return results
    .filter(({ job }) => {
      if (job.sources.some((s) => seen.has(s.url))) return false;
      for (const s of job.sources) seen.add(s.url);
      return true;
    })
    .slice(0, 3);
}
