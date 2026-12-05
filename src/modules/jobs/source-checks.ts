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

/** Match the public catalog's trailing 168-hour source check window. */
export function hasRecentSourceValidation(
  sources: readonly Pick<
    PublishedJob["sources"][number],
    "isDemo" | "freshness" | "lastValidatedAt" | "employerCheck"
  >[],
  now: number,
) {
  const cutoff = now - 7 * 24 * 60 * 60 * 1000;
  return sources.some((source) => {
    if (source.isDemo || source.freshness !== "current" || !source.lastValidatedAt) return false;
    const checkedAt = Date.parse(source.lastValidatedAt);
    if (checkedAt < cutoff || checkedAt > now || !Number.isFinite(checkedAt)) return false;
    if (!source.employerCheck) return true;
    const employerCheckedAt = Date.parse(source.employerCheck.checkedAt ?? "");
    return (
      source.employerCheck.status === "listed" &&
      employerCheckedAt >= cutoff &&
      employerCheckedAt <= now
    );
  });
}
