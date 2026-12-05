import type { PublishedJob } from "./model";

/** A past successful observation, not a guarantee that the opening is still available. */
export function latestSourceCheck(
  sources: readonly Pick<PublishedJob["sources"][number], "isDemo" | "lastValidatedAt">[],
): string | null {
  let latest: string | null = null;
  let latestTime = -Infinity;
  for (const source of sources) {
    if (source.isDemo || !source.lastValidatedAt) continue;
    const time = Date.parse(source.lastValidatedAt);
    if (Number.isFinite(time) && time > latestTime) {
      latest = source.lastValidatedAt;
      latestTime = time;
    }
  }
  return latest;
}
