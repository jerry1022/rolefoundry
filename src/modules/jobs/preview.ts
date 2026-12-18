import type { PublishedJob } from "./model";
import { companyKey } from "./company-directory";
import { requirementPracticeHref } from "./requirement-focus";
import {
  discoverableOpening,
  hasRecentSourceValidation,
  preferredOpeningSource,
} from "./source-checks";
export interface PublicRolePreview {
  id: string;
  company: string;
  title: string;
  summary: string;
  location: string | null;
  workplace: PublishedJob["workplace"];
  practiceHref: string | null;
  source: {
    publisher: string;
    url: string;
    lastValidatedAt: string | null;
    recentlyVerified: boolean;
    employerCheck?: PublishedJob["sources"][number]["employerCheck"];
  };
  uncertain: boolean;
  zhTw: { title: string; summary: string } | null;
}
const excerpt = (text: string) => {
  const points = Array.from(text);
  return points.slice(0, 360).join("") + (points.length > 360 ? "…" : "");
};

/** Prefer a different employer in each slot, then fill in from the newest remaining jobs. */
export function recentRolePreviews(jobs: PublishedJob[], now: number) {
  const companies = new Set<string>();
  const seen = new Set<string>();
  const first: PublishedJob[] = [];
  const others: PublishedJob[] = [];
  const unconfirmed: PublishedJob[] = [];
  for (const job of jobs) {
    if (
      seen.has(job.id) ||
      !job.sources.some((source) => !source.isDemo) ||
      (job.expiresAt && !(Date.parse(job.expiresAt) > now)) ||
      !(Date.parse(job.publishedAt) <= now)
    )
      continue;
    seen.add(job.id);
    if (!discoverableOpening(job, now)) {
      unconfirmed.push(job);
      continue;
    }
    const key = companyKey(job.company);
    if (companies.has(key)) others.push(job);
    else {
      companies.add(key);
      first.push(job);
      if (first.length === 6) break;
    }
  }
  return first
    .concat(others, unconfirmed)
    .slice(0, 6)
    .map((job) => publicRolePreview(job, now));
}
/** Landing payloads omit full requirements and resume-independent catalog details. */
export function publicRolePreview(job: PublishedJob, now = Date.now()): PublicRolePreview {
  const source = preferredOpeningSource(job.sources, now);
  const translation = job.translations?.["zh-TW"],
    reviewed = translation && translation.responsibilities.length === job.responsibilities.length;
  const canPractice =
    !source.isDemo &&
    source.freshness === "current" &&
    source.employerCheck?.status !== "not-listed" &&
    (!job.expiresAt || Date.parse(job.expiresAt) > now);
  const practiceHref = canPractice ? homePracticeHref(job) : null;
  return {
    id: job.id,
    company: job.company,
    title: job.title,
    summary: excerpt(job.summary),
    location: job.location,
    workplace: job.workplace,
    practiceHref,
    source: {
      publisher: source.publisher,
      url: source.url,
      lastValidatedAt: source.lastValidatedAt ?? null,
      recentlyVerified: hasRecentSourceValidation([source], now),
      ...(source.employerCheck
        ? {
            employerCheck: {
              status: source.employerCheck.status,
              checkedAt: source.employerCheck.checkedAt,
            },
          }
        : {}),
    },
    uncertain: job.sources.some((s) => s.freshness === "uncertain"),
    zhTw: reviewed ? { title: translation.title, summary: excerpt(translation.summary) } : null,
  };
}

function homePracticeHref(job: PublishedJob) {
  const index = job.requirements.findIndex(
    (requirement) => requirement.priority === "mandatory" && requirement.skills.length > 0,
  );
  return index < 0 ? `/warmup/?job=${job.id}` : requirementPracticeHref(job, index);
}
