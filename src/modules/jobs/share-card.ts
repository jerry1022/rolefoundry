import type { PublishedJob } from "./model";
import { careerPaths } from "./specializations";

export const roleShareCardSize = { width: 1200, height: 630 };

export function hasRoleShareCard(job: PublishedJob) {
  return job.sources.some((source) => !source.isDemo);
}

export function roleShareImage(job: PublishedJob, canonicalRoleUrl: string) {
  if (!hasRoleShareCard(job)) return;
  return {
    url: `${canonicalRoleUrl}share-card/`,
    alt: `${job.title} at ${job.company} | RoleFoundry`,
    ...roleShareCardSize,
  };
}

// The built-in renderer can fetch missing glyphs remotely. Only use its bundled ASCII glyphs.
// Social metadata and alt text still carry the exact posting title in its original language.
function bundledText(value: string | null, limit: number) {
  const text = value
    ?.normalize("NFKD")
    .replace(/\p{Mark}/gu, "")
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
  if (!text || !/^[\x20-\x7e]+$/.test(text)) return undefined;
  return text.length <= limit ? text : `${text.slice(0, limit - 3).trimEnd()}...`;
}

export function roleShareCardContent(job: PublishedJob) {
  const specialization = careerPaths.find(({ id }) => id === job.specialization)?.title;
  const exactTitle = bundledText(job.title, 112);
  return {
    title: exactTitle ?? specialization ?? "Explore this role",
    company: bundledText(job.company, 67),
    facts: [bundledText(job.location, 42), job.workplace].filter(Boolean).join("  |  "),
    label: exactTitle ? "PUBLIC JOB POSTING" : "PUBLIC JOB POSTING  /  CAREER SPECIALIZATION",
  };
}
