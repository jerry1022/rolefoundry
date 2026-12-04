import { ashbyAdapter } from "./adapters/ashby";
import { greenhouseAdapter } from "./adapters/greenhouse";
import { leverAdapter } from "./adapters/lever";
import { remoteOKAdapter } from "./adapters/remoteok";
import { jobicyAdapter } from "./adapters/jobicy";
import { crawlEnvelope } from "./envelope";
import type { CrawlAdapter, CrawlAdapterId, CrawlContext } from "./model";

export { crawlAdapterIds, crawlAdapterIdSchema, crawlLimits, knownPostingSchema } from "./model";
export type { CrawlAdapterId, CrawlContext, KnownPosting } from "./model";
export type { CrawlSummary, ImportRecord } from "./envelope";

/** Adding a provider means one parser here; filtering, mapping and batching are shared. */
export const crawlAdapters: Readonly<Record<CrawlAdapterId, CrawlAdapter>> = {
  greenhouse: greenhouseAdapter,
  lever: leverAdapter,
  ashby: ashbyAdapter,
  remoteok: remoteOKAdapter,
  jobicy: jobicyAdapter,
};

/** Pure: provider listing text in, the existing import JSON envelope out. */
export function crawl(adapter: CrawlAdapterId, text: string, context: CrawlContext) {
  return crawlEnvelope(crawlAdapters[adapter].parse(text), context);
}
