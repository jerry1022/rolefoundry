import { parseEmployerPosting, employerPostingUrl } from "./employer-posting";
import type { PublishedJob } from "./model";

/** Offer canonical links for review without guessing a board from a company name. */
export function unlinkedDirectPostings(jobs: PublishedJob[], now: number) {
  return jobs.flatMap((job) => {
    if (job.expiresAt && !(Date.parse(job.expiresAt) > now)) return [];
    return job.sources.flatMap((source) => {
      if (source.isDemo || source.employerCheck || source.freshness !== "current") return [];
      const posting = parseEmployerPosting(source.url);
      return posting ? [{ job, source, href: employerPostingUrl(posting) }] : [];
    });
  });
}
