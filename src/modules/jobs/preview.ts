import type { PublishedJob } from "./model";
import { requirementPracticeHref } from "./requirement-focus";
import { hasRecentSourceValidation } from "./source-checks";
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
/** Landing payloads omit full requirements and resume-independent catalog details. */
export function publicRolePreview(job: PublishedJob, now = Date.now()): PublicRolePreview {
  const source =
    job.sources.find((s) => hasRecentSourceValidation([s], now)) ??
    job.sources.find(
      (s) => !s.isDemo && s.freshness === "current" && s.employerCheck?.status !== "not-listed",
    ) ??
    job.sources.find((s) => !s.isDemo && s.freshness === "current") ??
    job.sources.find((s) => !s.isDemo) ??
    job.sources[0];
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
