import {
  directorySnapshot,
  summarizeOpening,
  type DirectoryCatalog,
  type CompanyOpening,
} from "./company-directory";
import { cityGuideHref, cityLanguages, jobCities, cityOpenings, employerCount } from "./city-guide";
import { remoteGuideHref } from "./remote-guide";
import { companyGuideHref, companyGuideSkills } from "./company-share";
/** Bounded public discovery, independent of Next metadata and private owner state. */
export async function publicRoleSitemap(
  catalog: DirectoryCatalog | null,
  origin: string,
  now = Date.now(),
) {
  return (await publicRoleDiscovery(catalog, origin, now)).entries;
}

export async function publicRoleDiscovery(
  catalog: DirectoryCatalog | null,
  origin: string,
  now = Date.now(),
) {
  const recentSkills = new Set<string>();
  const entries = ["/", "/jobs/", "/radar/", "/prepare/", "/warmup/"].map((path) => ({
    url: origin + path,
  }));
  if (!catalog) return { entries, recentSkills };
  entries.push(
    { url: origin + "/zh-tw/" },
    { url: origin + "/ja/" },
    { url: origin + "/courses/" },
  );
  const snapshot = await directorySnapshot(catalog, undefined, () => now);
  // A partial directory must not reduce existing sitemap coverage (up to 500 jobs).
  const { openings, partial } =
    snapshot && !snapshot.partial
      ? {
          openings: snapshot.openings.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
          partial: false,
        }
      : await scanSitemap(catalog, now);
  // Reuse the job scan for the skills directory. A partial directory is noindex.
  if (!snapshot?.partial && !partial) {
    for (const job of openings)
      if (job.recent) for (const tag of job.required) recentSkills.add(tag.skill);
  }
  for (const job of openings) entries.push({ url: origin + "/roles/" + job.id + "/" });
  const remote = openings.filter((job) => job.workplace === "Remote" && job.recent);
  if (employerCount(remote) >= 2) {
    for (const locale of cityLanguages) entries.push({ url: origin + remoteGuideHref(locale) });
  }
  for (const city of jobCities) {
    if (employerCount(cityOpenings(city, openings)) < 2) continue;
    for (const locale of cityLanguages) entries.push({ url: origin + cityGuideHref(city, locale) });
  }
  for (const skill of companyGuideSkills(openings)) {
    entries.push({ url: origin + companyGuideHref(skill) });
  }
  return { entries, recentSkills };
}

async function scanSitemap(catalog: DirectoryCatalog, now: number) {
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
    }
    // The fallback job directory scans at most six pages, while role URLs cover ten.
    if (!page.nextCursor) return { openings, partial: i >= 6 };
    if (seen.has(page.nextCursor)) throw Error("Repeated sitemap cursor");
    seen.add(page.nextCursor);
    cursor = page.nextCursor;
  }
  return { openings, partial: true };
}
