import type { CatalogPage, PublishedJob } from "./model";

export type CatalogSample = {
  jobs: PublishedJob[];
  revision: number;
  asOf: number;
  cursors: string[];
  nextCursor: string | null;
  limited: boolean;
};

// Merge up to six newest-first public batches from one revision. Refresh with no previous sample.
export function appendCatalogPage(
  previous: CatalogSample | undefined,
  page: Pick<CatalogPage, "data" | "nextCursor" | "revision">,
  asOf: number,
): CatalogSample | null {
  if (page.data.length > 50) return null;
  if (previous && (!previous.nextCursor || previous.revision !== page.revision)) return null;
  const cursors = previous?.nextCursor ? [...previous.cursors, previous.nextCursor] : [];
  if (page.nextCursor !== null && (!page.nextCursor || cursors.includes(page.nextCursor)))
    return null;
  const jobs = [...(previous?.jobs ?? [])];
  const seen = new Map(jobs.map((job) => [job.id, job.versionId]));
  for (const job of page.data) {
    const version = seen.get(job.id);
    if (version && version !== job.versionId) return null;
    if (version) continue;
    seen.set(job.id, job.versionId);
    jobs.push(job);
  }
  const limited = !!page.nextCursor && cursors.length >= 5;
  return {
    jobs,
    revision: page.revision,
    asOf,
    cursors,
    nextCursor: limited ? null : page.nextCursor,
    limited,
  };
}
