import { z } from "zod";
import { ImportFailure } from "../../model";
import { decodeEntities } from "../html";
import type { CrawlAdapter, CrawledPosting } from "../model";
import { bounded, parseJson, salary, text, workplace } from "./shared";

/**
 * Greenhouse Job Board API: GET https://boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true
 * `content` is HTML that is entity-escaped once more.
 */
const jobSchema = z.object({
  id: z.union([z.number().int(), z.string().regex(/^\d{1,20}$/)]),
  absolute_url: z.string(),
  title: z.string(),
  company_name: z.string().nullish(),
  location: z.object({ name: z.string().nullish() }).nullish(),
  metadata: z.array(z.object({ name: z.string().nullish(), value: z.unknown() })).nullish(),
  content: z.string().nullish(),
});
const listingSchema = z.object({
  jobs: z.array(z.unknown()),
  meta: z.object({ total: z.number().int().nonnegative() }).nullish(),
});

/** Greenhouse pay transparency block: <div class="pay-range"><span>$190,000</span>…<span>$230,000 USD</span>. */
function payRange(html: string) {
  const block = /class="pay-range"[^>]*>([\s\S]{0,600}?)<\/div>/i.exec(html)?.[1];
  if (!block) return null;
  const spans = [...block.matchAll(/<span(?![^>]*divider)[^>]*>([^<]*)<\/span>/gi)].map((m) =>
      decodeEntities(m[1]).trim(),
    ),
    amounts = spans.map((value) => /([\d][\d,]*(?:\.\d+)?)/.exec(value)?.[1]).filter(Boolean),
    currency =
      /\b([A-Z]{3})\b/.exec(spans.join(" "))?.[1] ?? (spans.join("").includes("$") ? "USD" : null);
  if (amounts.length !== 2) return null;
  const [min, max] = amounts.map((value) => Number(value!.replace(/,/g, "")));
  return salary(min, max, currency, "year");
}

export const greenhouseAdapter: CrawlAdapter = {
  id: "greenhouse",
  parse(raw) {
    const listing = listingSchema.safeParse(parseJson(raw));
    if (!listing.success) throw new ImportFailure("invalid-envelope");
    const { items, complete } = bounded(listing.data.jobs),
      postings: CrawledPosting[] = [];
    let skipped = 0;
    for (const item of items) {
      const job = jobSchema.safeParse(item);
      const title = job.success ? text(job.data.title) : null;
      if (!job.success || !title) {
        skipped++;
        continue;
      }
      const html = decodeEntities(job.data.content ?? ""),
        locationType = job.data.metadata?.find((entry) =>
          /location type|workplace/i.test(entry.name ?? ""),
        );
      postings.push({
        externalId: String(job.data.id),
        url: job.data.absolute_url.trim(),
        title,
        company: text(job.data.company_name),
        location: text(job.data.location?.name),
        workplace: workplace(typeof locationType?.value === "string" ? locationType.value : null),
        descriptionHtml: html,
        salary: payRange(html),
      });
    }
    const total = listing.data.meta?.total;
    return {
      postings,
      complete:
        complete && skipped === 0 && (total === undefined || total === listing.data.jobs.length),
    };
  },
};
