import type { CompanySnapshot } from "./company-snapshot";
import { hasRecentSourceValidation } from "./source-checks";
import { jobSearchHref } from "./search-link";

const recent = { q: "", limit: 20, sort: "newest", freshness: "recent-validation" } as const;
export const homeSearches = {
  employer: jobSearchHref({ ...recent, freshness: "employer-confirmed" }),
  remote: jobSearchHref({ ...recent, workplace: "Remote" }),
  pay: jobSearchHref({ ...recent, salaryDisclosure: "stated" }),
};

/** Count roles once per search. Each link uses the matching public catalog filter. */
export function homeSearchCounts(snapshot: CompanySnapshot, now: number) {
  const counts = { employer: 0, remote: 0, pay: 0 };
  for (const job of snapshot.data) {
    if (
      !(Date.parse(job.publishedAt) <= now) ||
      (job.expiresAt && !(Date.parse(job.expiresAt) > now)) ||
      !hasRecentSourceValidation(job.sources, now)
    )
      continue;
    if (hasRecentSourceValidation(job.sources, now, true)) counts.employer++;
    if (job.workplace === "Remote") counts.remote++;
    if (job.salaryDisclosed) counts.pay++;
  }
  return { counts, partial: snapshot.partial, asOf: now };
}
export type HomeSearchCounts = ReturnType<typeof homeSearchCounts>;

// WebKit and Node use different separators when formatting English dates
// with hours. Use one explicit UTC stamp during SSR and hydration.
export function homeSearchTime(asOf: number) {
  return new Date(asOf).toISOString().slice(0, 16).replace("T", " ") + " UTC";
}
