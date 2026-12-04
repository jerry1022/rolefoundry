import { createHash } from "node:crypto";
import { z } from "zod";
import { ImportFailure } from "../../model";
import { decodeEntities } from "../html";
import type { CrawlAdapter } from "../model";
import { bounded, parseJson, salary, text } from "./shared";

/** Public API attribution notice reviewed on 2026-12-04. */
export const jobicyNoticeHash = "d8b0a1f0ec3d5387b59d8b215aa24153c9d3f4670d24d91286b2cb5aacf4568b";

const numeric = z.preprocess(
  (value) => (typeof value === "number" && Number.isFinite(value) ? value : undefined),
  z.number().nonnegative().max(1_000_000_000).optional(),
);
const postingSchema = z.object({
  id: z.union([z.string().regex(/^\d{1,20}$/), z.number().int().positive()]).transform(String),
  url: z.url(),
  jobTitle: z.string(),
  companyName: z.string(),
  jobDescription: z.string(),
  jobGeo: z.string().nullish(),
  salaryMin: numeric,
  salaryMax: numeric,
  salaryCurrency: z.string().nullish(),
  salaryPeriod: z.string().nullish(),
});

function period(value: string | null | undefined) {
  switch (value?.toLowerCase()) {
    case "year":
    case "yearly":
    case "annual":
    case "annually":
      return "year";
    case "month":
    case "monthly":
      return "month";
    case "hour":
    case "hourly":
      return "hour";
    default:
      return null;
  }
}

export function parseJobicyPage(raw: string, reviewedNoticeHash = jobicyNoticeHash) {
  const listing = z
    .object({
      friendlyNotice: z.string().min(1),
      jobs: z.array(z.unknown()),
      success: z.literal(true).optional(),
      nextCursor: z.string().min(1).max(4096).nullish(),
      hasMore: z.boolean().optional(),
    })
    .safeParse(parseJson(raw));
  if (
    !listing.success ||
    createHash("sha256")
      .update(listing.data.friendlyNotice.replace(/\s+/g, " ").trim())
      .digest("hex") !== reviewedNoticeHash
  )
    throw new ImportFailure("invalid-envelope");
  return listing.data;
}

/** Public listings retain Jobicy's canonical link, never paid ATS links or logos. */
export function createJobicyAdapter(reviewedNoticeHash = jobicyNoticeHash): CrawlAdapter {
  return {
    id: "jobicy",
    parse(raw) {
      const listing = parseJobicyPage(raw, reviewedNoticeHash);
      const postings = [];
      for (const item of bounded(listing.jobs).items) {
        const parsed = postingSchema.safeParse(item);
        if (!parsed.success) continue;
        const d = parsed.data,
          url = new URL(d.url),
          title = text(decodeEntities(d.jobTitle)),
          company = text(decodeEntities(d.companyName));
        if (
          !title ||
          !company ||
          url.protocol !== "https:" ||
          url.hostname !== "jobicy.com" ||
          url.username ||
          url.password ||
          url.port ||
          url.search ||
          url.hash ||
          !/^\/jobs\/\d+-[^/]+\/?$/.test(url.pathname) ||
          !url.pathname.startsWith(`/jobs/${d.id}-`)
        )
          continue;
        postings.push({
          externalId: d.id,
          url: url.href,
          title,
          company,
          location: text(d.jobGeo),
          workplace: "Remote" as const,
          descriptionHtml: d.jobDescription,
          salary: salary(d.salaryMin, d.salaryMax, d.salaryCurrency, period(d.salaryPeriod)),
        });
      }
      // Even a fully traversed seven-day feed is not a complete open-job inventory.
      return { postings, complete: false };
    },
  };
}

export const jobicyAdapter = createJobicyAdapter();
