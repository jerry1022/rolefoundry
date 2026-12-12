import "server-only";
import { parseEmployerPosting, type OpeningAvailability } from "../employer-posting";
import type { PublishedJob } from "../model";
import { preferredOpeningSource } from "../source-checks";
import { probeEmployerPosting } from "./employer-check";
import { ApplicationError } from "../../platform/errors";

type Result = Omit<OpeningAvailability, "url">;

// Only use the current published link. A visitor cannot select the host, board or posting ID.
// Bound both concurrent provider requests and the small result cache per running instance.
export function createAvailabilityLookup(probe = probeEmployerPosting, clock = Date.now) {
  const cached = new Map<string, { expires: number; result: Result }>();
  const pending = new Map<string, Promise<Result>>();
  return async (
    job: PublishedJob,
    version: string,
    sourceId: string,
  ): Promise<OpeningAvailability> => {
    const now = clock();
    const source = preferredOpeningSource(job.sources, now);
    const posting = source && parseEmployerPosting(source.url);
    if (
      !posting ||
      source.isDemo ||
      source.id !== sourceId ||
      version !== job.versionId ||
      (job.expiresAt && Date.parse(job.expiresAt) <= now)
    )
      throw new ApplicationError("RF_NOT_FOUND", 404, "The job is unavailable.");
    const key = JSON.stringify([posting.provider, posting.board, posting.postingId]);
    const previous = cached.get(key);
    if (previous && previous.expires > now) return { ...previous.result, url: source.url };
    let check = pending.get(key);
    if (!check) {
      if (pending.size >= 3)
        return { status: "unavailable", checkedAt: new Date(now).toISOString(), url: source.url };
      check = probe(posting, AbortSignal.timeout(6500))
        .then((status) => {
          const time = clock();
          const result = { status, checkedAt: new Date(time).toISOString() };
          cached.delete(key);
          if (cached.size >= 128) cached.delete(cached.keys().next().value!);
          cached.set(key, {
            expires: time + (status === "unavailable" ? 30_000 : 600_000),
            result,
          });
          return result;
        })
        .finally(() => pending.delete(key));
      pending.set(key, check);
    }
    return { ...(await check), url: source.url };
  };
}

export const openingAvailability = createAvailabilityLookup();
