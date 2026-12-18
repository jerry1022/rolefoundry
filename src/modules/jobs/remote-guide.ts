import type { Locale } from "@/lib/i18n";
import type { JobQuery, PublishedJob } from "./model";
import { locationMatches, knownLocationMatches } from "./location";
import {
  discoverableOpening,
  hasRecentSourceValidation,
  preferredOpeningSource,
} from "./source-checks";
import { companyCandidate } from "./company-directory";

export function remoteGuideHref(locale: Locale) {
  return "/jobs/remote/" + (locale === "en" ? "" : locale.toLowerCase() + "/");
}
export function remoteQuery(paid = false): JobQuery {
  return {
    q: "",
    workplace: "Remote",
    sort: "newest",
    freshness: "recent-validation",
    limit: 20,
    ...(paid && { salaryDisclosure: "stated" }),
  };
}

// Only the entire published location label counts. In particular "Anywhere
// in Canada" must never be promoted to an unrestricted location.
export function isAnywhere(location: string | null) {
  return /^(anywhere|worldwide|world[- ]wide|global|全球|世界中)$/iu.test(
    location?.normalize("NFKC").trim() ?? "",
  );
}

const evidencePattern =
  /\b(?:time[ -]?zones?|utc[+-]?\d*|gmt[+-]?\d*|working hours|overlap (?:with|at least)|resid(?:e|ing) (?:in|within)|(?:local|permanent) residency|must (?:live|be (?:based|located))|based in|remote(?:ly)? (?:only|from|within|in)|eligible to work|work authori[sz]ation)\b|時區|居住|勤務時間|タイムゾーン/iu;

/** A verbatim excerpt for review. Never use a keyword as proof of eligibility. */
export function remoteEvidence(job: PublishedJob) {
  for (const line of [
    ...job.requirements.map((r) => r.text),
    job.summary,
    ...job.responsibilities,
  ]) {
    if (!line) continue;
    const match = evidencePattern.exec(line);
    if (!match) continue;
    const before =
      line
        .slice(0, match.index)
        .split(/(?:[.!?]\s+|[。！？\n])/u)
        .at(-1) ?? "";
    const after = line.slice(match.index).split(/(?<=[.!?。！？])\s+|\n/u)[0];
    const left = Array.from(before),
      right = Array.from(after);
    return (
      (left.length > 70 ? "…" : "") +
      left.slice(-70).join("") +
      right.slice(0, 155).join("") +
      (right.length > 155 ? "…" : "")
    );
  }
  return null;
}

export function remoteOpenings(jobs: PublishedJob[], now: number) {
  return jobs.flatMap((job) => {
    if (
      job.workplace !== "Remote" ||
      !discoverableOpening(job, now) ||
      !hasRecentSourceValidation(job.sources, now)
    )
      return [];
    const source = preferredOpeningSource(job.sources, now);
    const employer = hasRecentSourceValidation([source], now, true);
    const checkedAt = employer ? source.employerCheck?.checkedAt : source.lastValidatedAt;
    if (!checkedAt) return [];
    const { required, translatedTitle } = companyCandidate(job);
    const { id, versionId, company, title, location, salary } = job;
    return [
      {
        id,
        versionId,
        company,
        title,
        translatedTitle,
        location,
        salary,
        employer,
        checkedAt,
        source: { publisher: source.publisher, url: source.url },
        authorization: job.conditions.workAuthorization,
        evidence: remoteEvidence(job),
        focus: required[0] ?? null,
      },
    ];
  });
}
export type RemoteOpening = ReturnType<typeof remoteOpenings>[number];

export function remoteMatches(
  rows: RemoteOpening[],
  place: string,
  includeAnywhere: boolean,
  paid: boolean,
) {
  const term = place.trim();
  const allowed = rows.filter((row) => !paid || row.salary);
  const explicit = allowed.filter((row) =>
    !term
      ? includeAnywhere || !isAnywhere(row.location)
      : isAnywhere(term)
        ? isAnywhere(row.location)
        : locationMatches(row.location ?? "", term),
  );
  const wider =
    term && includeAnywhere && !isAnywhere(term)
      ? allowed.filter((row) => isAnywhere(row.location) && !explicit.includes(row))
      : [];
  return { explicit, wider };
}

/** Keep buttons grounded in location names seen in the public listings.
 * For compound labels, only use the existing reviewed aliases. */
export function remotePlaces(rows: RemoteOpening[], paid: boolean) {
  const options = new Set<string>();
  for (const { location } of rows) {
    if (!location || isAnywhere(location)) continue;
    for (const part of location.split(/[,;]/u)) {
      const name = part.trim();
      if (name.length > 1 && name.length <= 24 && knownLocationMatches(name, name))
        options.add(name);
    }
  }
  const top = [...options]
    .map((name) => ({ name, count: remoteMatches(rows, name, false, paid).explicit.length }))
    .filter(({ count }) => count > 0)
    .sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : 1))
    .filter(
      (item, i, all) =>
        !all.slice(0, i).some((other) => knownLocationMatches(other.name, item.name)),
    )
    .slice(0, 4);
  const count = remoteMatches(rows, "Anywhere", false, paid).explicit.length;
  return count ? [{ name: "Anywhere", count }, ...top] : top;
}
