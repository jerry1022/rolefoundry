import { z } from "zod";
import type { SkillDictionary } from "../../skills/model";
import type { workplaces } from "../../jobs/model";

/** Public ATS job-board APIs with a documented, unauthenticated JSON listing. */
export const crawlAdapterIds = ["greenhouse", "lever", "ashby", "remoteok", "jobicy"] as const;
export const crawlAdapterIdSchema = z.enum(crawlAdapterIds);
export type CrawlAdapterId = z.infer<typeof crawlAdapterIdSchema>;

export const crawlLimits = {
  /** Raw listing bytes. Large boards with full descriptions reach ~15 MiB. */
  rawBytes: 32 * 1024 * 1024,
  /** Postings parsed from one listing; anything larger is treated as incomplete. */
  postings: 5000,
  /** Records emitted into one sealed batch (the import pipeline's row limit). */
  records: 100,
  /** Serialized envelope budget, kept below the 2 MiB import limit. */
  envelopeBytes: 1_800_000,
  summaryChars: 1200,
  itemChars: 400,
  responsibilities: 10,
  requirements: 12,
  skillsPerRequirement: 9,
  /**
   * A run that would close more than this share of known postings (and more than
   * `closureFloor`) looks like a provider fault, so it closes nothing.
   */
  closureShare: 0.5,
  closureFloor: 10,
} as const;

export interface CrawledSalary {
  min: number | null;
  max: number | null;
  currency: string;
  interval: "hour" | "month" | "year";
}

/** One posting in a provider-neutral shape, before AI filtering and field mapping. */
export interface CrawledPosting {
  externalId: string;
  url: string;
  title: string;
  company: string | null;
  location: string | null;
  workplace: (typeof workplaces)[number] | null;
  /** Description markup; adapters pass plain text through as escaped paragraphs. */
  descriptionHtml: string;
  salary: CrawledSalary | null;
}

export interface CrawlListing {
  postings: CrawledPosting[];
  /** False when the provider listing may be partial, which disables closure detection. */
  complete: boolean;
}

export interface CrawlAdapter {
  readonly id: CrawlAdapterId;
  parse(text: string): CrawlListing;
}

export interface KnownPosting {
  externalId: string;
  url: string;
  lastSeenAt: string | null;
}

/** Everything the pure crawl step needs; loaded by the worker under the fetch lease. */
export interface CrawlContext {
  /** Display name from the deployment definition when the provider omits it. */
  company: string | null;
  /** Source policy: postings linking elsewhere would only become rejected rows. */
  allowedHosts: readonly string[];
  permittedFields: readonly string[];
  allowClosure: boolean;
  closeMissing: boolean;
  /** Postings this source currently links to; the basis for closure detection. */
  known: readonly KnownPosting[];
  /** External IDs this source has sealed before, least recently observed first. */
  sealed: readonly string[];
  dictionary: SkillDictionary;
}

export const knownPostingSchema = z.object({
  externalId: z.string().min(1).max(200),
  url: z.string().max(2048),
  lastSeenAt: z.string().nullable(),
});
