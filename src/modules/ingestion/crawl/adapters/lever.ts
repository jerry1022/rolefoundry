import { z } from "zod";
import { ImportFailure } from "../../model";
import { escapeHtml, plainTextToHtml } from "../html";
import type { CrawlAdapter, CrawledPosting, CrawledSalary } from "../model";
import { bounded, joinPostedLocations, parseJson, salary, text, workplace } from "./shared";

/**
 * Lever Postings API: GET https://api.lever.co/v0/postings/{company}?mode=json
 * The response is a bare array; `lists` carries titled bullet sections.
 */
const postingSchema = z.object({
  id: z.string().min(1).max(200),
  text: z.string(),
  hostedUrl: z.string(),
  categories: z
    .object({
      location: z.string().nullish(),
      allLocations: z.array(z.unknown()).nullish().catch(undefined),
      commitment: z.string().nullish(),
    })
    .nullish(),
  workplaceType: z.string().nullish(),
  description: z.string().nullish(),
  descriptionPlain: z.string().nullish(),
  lists: z.array(z.object({ text: z.string(), content: z.string() })).nullish(),
  additional: z.string().nullish(),
  salaryRange: z
    .object({
      min: z.number().nullish(),
      max: z.number().nullish(),
      currency: z.string().nullish(),
      interval: z.string().nullish(),
    })
    .nullish(),
});

const intervals: Record<string, CrawledSalary["interval"]> = {
  "per-year-salary": "year",
  "per-month-salary": "month",
  "per-hour-wage": "hour",
};

export const leverAdapter: CrawlAdapter = {
  id: "lever",
  parse(raw) {
    const listing = z.array(z.unknown()).safeParse(parseJson(raw));
    if (!listing.success) throw new ImportFailure("invalid-envelope");
    const { items, complete } = bounded(listing.data),
      postings: CrawledPosting[] = [];
    let skipped = 0;
    for (const item of items) {
      const posting = postingSchema.safeParse(item);
      const title = posting.success ? text(posting.data.text) : null;
      if (!posting.success || !title) {
        skipped++;
        continue;
      }
      const data = posting.data,
        description = data.description || plainTextToHtml(data.descriptionPlain ?? ""),
        // Each list becomes a headed section, matching the HTML section parser.
        lists = (data.lists ?? [])
          .map((list) => `<h3>${escapeHtml(list.text)}</h3><ul>${list.content}</ul>`)
          .join("");
      postings.push({
        externalId: data.id,
        url: data.hostedUrl.trim(),
        title,
        company: null,
        location: joinPostedLocations(
          data.categories?.location,
          data.categories?.allLocations ?? [],
        ),
        workplace: workplace(data.workplaceType),
        descriptionHtml: description + lists + (data.additional ?? ""),
        salary: data.salaryRange
          ? salary(
              data.salaryRange.min,
              data.salaryRange.max,
              data.salaryRange.currency,
              intervals[data.salaryRange.interval ?? ""] ?? null,
            )
          : null,
      });
    }
    return { postings, complete: complete && skipped === 0 };
  },
};
