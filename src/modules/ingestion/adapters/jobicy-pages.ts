import { FeedFailure, ImportFailure, ingestionLimits } from "../model";
import type { ApprovedFeed } from "../ports";
import { crawlLimits } from "../crawl/model";
import { parseJobicyPage, jobicyNoticeHash } from "../crawl/adapters/jobicy";

export const jobicyPageLimit = 5;
type ReadOne = (feed: ApprovedFeed, signal: AbortSignal) => Promise<string>;

/** Opaque cursors stay on the approved URL; every page uses the same DNS/TLS reader. */
export async function readJobicyPages(
  feed: ApprovedFeed,
  outer: AbortSignal,
  readOne: ReadOne,
  reviewedNoticeHash = jobicyNoticeHash,
): Promise<string> {
  const signal = AbortSignal.any([outer, AbortSignal.timeout(ingestionLimits.fetchDeadlineMs)]),
    cursors = new Set<string>(),
    jobs: unknown[] = [];
  let nextUrl = feed.url,
    bytes = 0,
    last: ReturnType<typeof parseJobicyPage> | undefined;
  for (let index = 0; index < jobicyPageLimit; index++) {
    if (signal.aborted) throw new FeedFailure("timeout");
    const raw = await readOne({ ...feed, url: nextUrl }, signal);
    bytes += new TextEncoder().encode(raw).byteLength;
    if (bytes > crawlLimits.rawBytes) throw new FeedFailure("too-large");
    last = parseJobicyPage(raw, reviewedNoticeHash);
    if (
      last.jobs.length > 100 ||
      (last.hasMore === true && !last.nextCursor) ||
      (last.hasMore === false && last.nextCursor)
    )
      throw new ImportFailure("invalid-envelope");
    jobs.push(...last.jobs);
    if (!last.nextCursor) break;
    if (cursors.has(last.nextCursor)) throw new ImportFailure("invalid-envelope");
    cursors.add(last.nextCursor);
    const next = new URL(feed.url);
    next.searchParams.set("cursor", last.nextCursor);
    nextUrl = next.href;
  }
  const combined = JSON.stringify({ ...last, jobs, jobCount: jobs.length });
  if (new TextEncoder().encode(combined).byteLength > crawlLimits.rawBytes)
    throw new FeedFailure("too-large");
  return combined;
}
