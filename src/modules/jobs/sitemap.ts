import { summarizeOpening, type CompanyOpening } from "./company-directory";
import { companyGuideHref, companyGuideSkills } from "./company-share";
import type { CatalogRepository } from "./ports";
/** Bounded public discovery, independent of Next metadata and private owner state. */
export async function publicRoleSitemap(
  catalog: Pick<CatalogRepository, "list"> | null,
  origin: string,
  now = Date.now(),
) {
  const entries = ["/", "/jobs/", "/radar/", "/prepare/", "/warmup/"].map((path) => ({
    url: origin + path,
  }));
  if (!catalog) return entries;
  entries.push(
    { url: origin + "/zh-tw/" },
    { url: origin + "/ja/" },
    { url: origin + "/courses/" },
  );
  const openings: CompanyOpening[] = [];
  let cursor: string | undefined, revision: number | undefined;
  const seen = new Set<string>(),
    ids = new Set<string>();
  for (let i = 0; i < 10; i++) {
    const page = await catalog.list({ q: "", limit: 50, ...(cursor ? { cursor } : {}) });
    if (revision !== undefined && revision !== page.revision)
      throw Error("Catalog changed during sitemap generation");
    revision = page.revision;
    for (const job of page.data) {
      if (ids.has(job.id)) continue;
      const opening = summarizeOpening(job, now);
      if (!opening) continue;
      ids.add(job.id);
      openings.push(opening);
      entries.push({ url: `${origin}/roles/${job.id}/` });
    }
    if (!page.nextCursor) break;
    if (seen.has(page.nextCursor)) throw Error("Repeated sitemap cursor");
    seen.add(page.nextCursor);
    cursor = page.nextCursor;
  }
  for (const skill of companyGuideSkills(openings)) {
    entries.push({ url: origin + companyGuideHref(skill) });
  }
  return entries;
}
