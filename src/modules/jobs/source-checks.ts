import type { PublishedJob } from "./model";

/** Surface an employer warning before a positive historical observation from another source. */
export function headlineEmployerCheck(
  sources: readonly Pick<
    PublishedJob["sources"][number],
    "isDemo" | "freshness" | "employerCheck"
  >[],
) {
  const publicSources = sources.filter((source) => !source.isDemo);
  const warning = publicSources.find((source) => source.employerCheck?.status === "not-listed");
  if (warning) return warning.employerCheck;

  let latest: PublishedJob["sources"][number]["employerCheck"];
  let latestTime = -Infinity;
  for (const { employerCheck, freshness } of publicSources) {
    if (freshness !== "current" || employerCheck?.status !== "listed" || !employerCheck.checkedAt)
      continue;
    const time = Date.parse(employerCheck.checkedAt);
    if (!Number.isFinite(time) || time <= latestTime) continue;
    latest = employerCheck;
    latestTime = time;
  }
  return latest;
}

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
  employerRequired = false,
) {
  const cutoff = now - 7 * 24 * 60 * 60 * 1000;
  return sources.some((source) => {
    if (source.isDemo || source.freshness !== "current" || !source.lastValidatedAt) return false;
    const checkedAt = Date.parse(source.lastValidatedAt);
    if (checkedAt < cutoff || checkedAt > now || !Number.isFinite(checkedAt)) return false;
    if (!source.employerCheck) return !employerRequired;
    const employerCheckedAt = Date.parse(source.employerCheck.checkedAt ?? "");
    return (
      source.employerCheck.status === "listed" &&
      employerCheckedAt >= cutoff &&
      employerCheckedAt <= now
    );
  });
}

/** Choose a published link from the strongest available source evidence. */
export function preferredOpeningSource<
  T extends Pick<
    PublishedJob["sources"][number],
    "isDemo" | "freshness" | "lastValidatedAt" | "employerCheck"
  >,
>(sources: readonly T[], now: number) {
  const publicSources = sources.filter((source) => !source.isDemo);
  const eligible = publicSources.filter((source) => source.employerCheck?.status !== "not-listed");
  return (
    eligible.find((source) => hasRecentSourceValidation([source], now, true)) ??
    eligible.find((source) => hasRecentSourceValidation([source], now)) ??
    eligible.find((source) => source.freshness === "current") ??
    eligible[0] ??
    publicSources.find((source) => source.freshness === "current") ??
    publicSources[0] ??
    sources[0]
  );
}

type DiscoverySources = Pick<PublishedJob, "expiresAt"> & {
  sources: Pick<PublishedJob["sources"][number], "isDemo" | "freshness" | "employerCheck">[];
};

/** Older listings can serve as examples without implying a recent verification. */
export function hasUsablePublicSource(job: DiscoverySources, now: number) {
  return (
    (!job.expiresAt || Date.parse(job.expiresAt) > now) &&
    job.sources.some(
      (source) =>
        !source.isDemo &&
        source.freshness === "current" &&
        source.employerCheck?.status !== "not-listed",
    )
  );
}

/** Use the same published source in a search card and its batch check. */
export function catalogOpeningSource(
  job: Pick<PublishedJob, "sources" | "expiresAt">,
  asOf?: number | null,
) {
  return asOf != null && (!job.expiresAt || Date.parse(job.expiresAt) > asOf)
    ? preferredOpeningSource(job.sources, asOf)
    : undefined;
}

/** Discovery requires a usable role and no contrary employer observation. */
export function discoverableOpening(
  job: DiscoverySources & Pick<PublishedJob, "publishedAt">,
  now: number,
) {
  return (
    Date.parse(job.publishedAt) <= now &&
    !job.sources.some((source) => source.isDemo) &&
    hasUsablePublicSource(job, now) &&
    headlineEmployerCheck(job.sources)?.status !== "not-listed"
  );
}
