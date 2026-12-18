import type { CompanyCandidate } from "./company-snapshot";
import { shareLocationName } from "./location";
import type { PublishedJob } from "./model";
import {
  discoverableOpening,
  hasRecentSourceValidation,
  preferredOpeningSource,
} from "./source-checks";

function postingKey(url: string) {
  return url.split("#")[0].replace(/\/$/, "");
}

export function openingAlternatives(
  source: PublishedJob,
  candidates: CompanyCandidate[],
  now: number,
) {
  const skills = new Set(
    source.requirements.flatMap((r) => (r.priority === "mandatory" ? r.skills : [])),
  );
  const seen = new Set(source.sources.map((s) => postingKey(s.url)));
  const ranked = candidates.flatMap((job) => {
    if (
      job.id === source.id ||
      job.versionId === source.versionId ||
      !discoverableOpening(job, now) ||
      !hasRecentSourceValidation(job.sources, now)
    )
      return [];
    const shared = job.required.filter((tag) => skills.has(tag.skill));
    const samePath = source.specialization === job.specialization;
    if (!samePath && !shared.length) return [];
    const link = preferredOpeningSource(job.sources, now);
    const employer = hasRecentSourceValidation([link], now, true);
    const checkedAt = employer ? link.employerCheck?.checkedAt : link.lastValidatedAt;
    if (!checkedAt) return [];
    return [
      {
        job,
        samePath,
        shared,
        employer,
        checkedAt,
        nearby: shareLocationName(source.location, job.location),
        sameWorkplace: !!source.workplace && job.workplace === source.workplace,
      },
    ];
  });
  ranked.sort(
    (a, b) =>
      Number(!!b.shared.length) - Number(!!a.shared.length) ||
      Number(b.nearby) - Number(a.nearby) ||
      b.shared.length - a.shared.length ||
      Number(b.samePath) - Number(a.samePath) ||
      Number(b.sameWorkplace) - Number(a.sameWorkplace) ||
      Number(b.employer) - Number(a.employer) ||
      b.job.publishedAt.localeCompare(a.job.publishedAt) ||
      a.job.id.localeCompare(b.job.id),
  );
  // Only send public display fields and the exact target requirement to the page.
  const ids = new Set<string>();
  return ranked
    .filter(({ job }) => {
      if (ids.has(job.id) || job.sources.some((s) => seen.has(postingKey(s.url)))) return false;
      ids.add(job.id);
      for (const s of job.sources) seen.add(postingKey(s.url));
      return true;
    })
    .slice(0, 3)
    .map(({ job, shared, employer, checkedAt }) => ({
      id: job.id,
      versionId: job.versionId,
      title: job.title,
      translatedTitle: job.translatedTitle,
      company: job.company,
      location: job.location,
      workplace: job.workplace,
      employer,
      checkedAt,
      focus: shared[0] ?? null,
    }));
}
export type OpeningAlternative = ReturnType<typeof openingAlternatives>[number];
