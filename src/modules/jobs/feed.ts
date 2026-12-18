import type { JobQuery, PublishedJob } from "./model";
import { jobFeedHref, jobSearchHref, jobSearchQuery, jobSearchFields } from "./search-link";
import { hasUsablePublicSource, headlineEmployerCheck } from "./source-checks";

export function jobFeedQuery(params: URLSearchParams): JobQuery | null {
  const allowed = new Set<string>(jobSearchFields);
  if ([...params.keys()].some((key) => !allowed.has(key))) return null;
  const query = jobSearchQuery(params);
  return query ? { ...query, sort: "newest", limit: 20 } : null;
}

// XML 1.0 text permits tab, LF, CR, and the standard Unicode character ranges.
function xml(text: string) {
  return text
    .replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

/** Only public listing facts and canonical role links. Descriptions and source URLs stay on the role page. */
export function jobFeedXml(
  jobs: readonly PublishedJob[],
  query: JobQuery,
  origin: string,
  now: number,
) {
  const seen = new Set<string>();
  const items: string[] = [];
  for (const job of jobs) {
    if (
      seen.has(job.id) ||
      job.sources.some((source) => source.isDemo) ||
      !hasUsablePublicSource(job, now) ||
      headlineEmployerCheck(job.sources)?.status === "not-listed"
    )
      continue;
    const published = Date.parse(job.publishedAt);
    if (!Number.isFinite(published) || published > now) continue;
    seen.add(job.id);
    const url = origin + "/roles/" + job.id + "/";
    const title = [job.title, job.company, job.location].filter(Boolean).join(" · ");
    items.push(`<item>
<title>${xml(title)}</title>
<link>${xml(url + "?utm_source=rolefoundry_feed&utm_medium=rss")}</link>
<guid isPermaLink="true">${xml(url)}</guid>
<pubDate>${new Date(published).toUTCString()}</pubDate>
</item>`);
    if (items.length === 20) break;
  }
  const newest = { ...query, sort: "newest" as const };
  const label = [
    query.q,
    query.location,
    query.specialization,
    query.requiredSkill && "Required " + query.requiredSkill,
    query.preferredSkill && "Preferred " + query.preferredSkill,
    query.salaryDisclosure && "Salary disclosed",
    query.workAuthorizationDisclosure && "Work authorization disclosed",
    query.freshness,
    query.level,
    query.workplace,
    query.track,
  ]
    .filter(Boolean)
    .join(" · ");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>RoleFoundry · ${xml(label || "Latest AI jobs")}</title>
<link>${xml(origin + jobSearchHref(newest))}</link>
<atom:link href="${xml(origin + jobFeedHref(newest))}" rel="self" type="application/rss+xml"/>
<description>Latest matching public roles added to RoleFoundry. Check the original listing before applying.</description>
<ttl>60</ttl>
${items.join("\n")}
</channel>
</rss>`;
}
