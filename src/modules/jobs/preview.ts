import type { PublishedJob } from "./model";
export interface PublicRolePreview {
  id: string;
  company: string;
  title: string;
  summary: string;
  location: string | null;
  workplace: PublishedJob["workplace"];
  source: { publisher: string; url: string };
  uncertain: boolean;
  zhTw: { title: string; summary: string } | null;
}
const excerpt = (text: string) => {
  const points = Array.from(text);
  return points.slice(0, 360).join("") + (points.length > 360 ? "…" : "");
};
/** Landing payloads omit full requirements and resume-independent catalog details. */
export function publicRolePreview(job: PublishedJob): PublicRolePreview {
  const source =
    job.sources.find((s) => !s.isDemo && s.freshness === "current") ??
    job.sources.find((s) => !s.isDemo) ??
    job.sources[0];
  const translation = job.translations?.["zh-TW"],
    reviewed = translation && translation.responsibilities.length === job.responsibilities.length;
  return {
    id: job.id,
    company: job.company,
    title: job.title,
    summary: excerpt(job.summary),
    location: job.location,
    workplace: job.workplace,
    source: { publisher: source.publisher, url: source.url },
    uncertain: job.sources.some((s) => s.freshness === "uncertain"),
    zhTw: reviewed ? { title: translation.title, summary: excerpt(translation.summary) } : null,
  };
}
