import { z } from "zod";
import { ImportFailure } from "../../model";
import { plainTextToHtml } from "../html";
import type { CrawlAdapter, CrawledPosting, CrawledSalary } from "../model";
import { bounded, joinPostedLocations, parseJson, salary, text, workplace } from "./shared";

/**
 * Ashby Posting API: GET https://api.ashbyhq.com/posting-api/job-board/{board}?includeCompensation=true
 * Unlisted postings are excluded; they are not public.
 */
const componentSchema = z.object({
  compensationType: z.string().nullish(),
  interval: z.string().nullish(),
  currencyCode: z.string().nullish(),
  minValue: z.number().nullish(),
  maxValue: z.number().nullish(),
});
const jobSchema = z.object({
  id: z.string().min(1).max(200),
  title: z.string(),
  jobUrl: z.string(),
  location: z.string().nullish(),
  secondaryLocations: z
    .array(z.object({ location: z.string().nullish() }).catch({}))
    .nullish()
    .catch(undefined),
  workplaceType: z.string().nullish(),
  isRemote: z.boolean().nullish(),
  isListed: z.boolean().nullish(),
  descriptionHtml: z.string().nullish(),
  descriptionPlain: z.string().nullish(),
  compensation: z.object({ summaryComponents: z.array(componentSchema).nullish() }).nullish(),
});
const listingSchema = z.object({ jobs: z.array(z.unknown()) });

const intervals: Record<string, CrawledSalary["interval"]> = {
  "1 YEAR": "year",
  "1 MONTH": "month",
  "1 HOUR": "hour",
};

export const ashbyAdapter: CrawlAdapter = {
  id: "ashby",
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
      const data = job.data;
      if (data.isListed === false) continue;
      const pay = data.compensation?.summaryComponents?.find(
        (part) => part.compensationType === "Salary",
      );
      postings.push({
        externalId: data.id,
        url: data.jobUrl.trim(),
        title,
        company: null,
        location: joinPostedLocations(
          data.location,
          data.secondaryLocations?.map((place) => place.location),
        ),
        workplace: workplace(data.workplaceType) ?? (data.isRemote ? "Remote" : null),
        descriptionHtml: data.descriptionHtml || plainTextToHtml(data.descriptionPlain ?? ""),
        salary: pay
          ? salary(
              pay.minValue,
              pay.maxValue,
              pay.currencyCode,
              intervals[pay.interval ?? ""] ?? null,
            )
          : null,
      });
    }
    return { postings, complete: complete && skipped === 0 };
  },
};
