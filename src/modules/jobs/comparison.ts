import { z } from "zod";
import type { PublishedJob } from "./model";
import { latestSourceCheck } from "./source-checks";
const idsSchema = z
  .array(z.uuid().transform((id) => id.toLowerCase()))
  .min(2)
  .max(3)
  .refine((ids) => new Set(ids).size === ids.length);
export function comparisonIds(value: string | string[] | undefined): string[] | null {
  if (typeof value !== "string" || value.length > 110) return null;
  const result = idsSchema.safeParse(value.split(","));
  return result.success ? result.data : null;
}
export function comparisonJob(job: PublishedJob) {
  const requirements = (["mandatory", "preferred"] as const).map((priority) => {
    const items = job.requirements.filter((r) => r.priority === priority);
    return { priority, total: items.length, items: items.slice(0, 5).map((r) => r.text) };
  });
  return {
    id: job.id,
    title: job.title,
    company: job.company,
    location: job.location,
    workplace: job.workplace,
    level: job.level,
    salary: job.salary,
    conditions: job.conditions,
    requirements,
    publishedAt: job.publishedAt,
    lastValidatedAt: latestSourceCheck(job.sources),
    sources: job.sources.map(({ name, publisher, url, freshness, isDemo, employerCheck }) => ({
      name,
      publisher,
      url,
      freshness,
      isDemo,
      employerCheck,
    })),
  };
}
export type ComparisonJob = ReturnType<typeof comparisonJob>;
export type ComparisonEntry =
  | { id: string; state: "available"; job: ComparisonJob }
  | { id: string; state: "unavailable" | "error" };
