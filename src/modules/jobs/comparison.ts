import { z } from "zod";
import type { PublishedJob } from "./model";
import { latestSourceCheck, preferredOpeningSource } from "./source-checks";
export const maxComparedRoles = 3;
const idsSchema = z
  .array(z.uuid().transform((id) => id.toLowerCase()))
  .min(2)
  .max(maxComparedRoles)
  .refine((ids) => new Set(ids).size === ids.length);
export function comparisonIds(value: string | string[] | undefined): string[] | null {
  if (typeof value !== "string" || value.length > 110) return null;
  const result = idsSchema.safeParse(value.split(","));
  return result.success ? result.data : null;
}
export function comparisonHref(ids: readonly string[]) {
  return `/compare/?jobs=${ids.map(encodeURIComponent).join(",")}`;
}
export const comparisonStudyId = "shared-role-study";
export function comparisonStudyHref(ids: readonly string[], skill?: string) {
  const focus = skill ? "&skill=" + encodeURIComponent(skill) : "";
  return `${comparisonHref(ids)}&study=1${focus}#${comparisonStudyId}`;
}
export function comparisonJob(job: PublishedJob, observedAt?: number) {
  const requirements = (["mandatory", "preferred"] as const).map((priority) => {
    // Keep the published index even when mandatory and preferred items alternate.
    const items = job.requirements.flatMap((r, index) =>
      r.priority === priority ? [{ index, text: r.text }] : [],
    );
    return { priority, items };
  });
  const requiredSkills = new Map<
    string,
    {
      index: number;
      labels: NonNullable<PublishedJob["requirements"][number]["skillLabels"]>;
      labelsZhTw: PublishedJob["requirements"][number]["skillLabelsZhTw"];
    }
  >();
  for (const [index, requirement] of job.requirements.entries()) {
    if (requirement.priority !== "mandatory") continue;
    for (const skill of requirement.skills) {
      if (requiredSkills.has(skill)) continue;
      requiredSkills.set(skill, {
        index,
        labels: requirement.skillLabels,
        labelsZhTw: requirement.skillLabelsZhTw,
      });
    }
  }
  return {
    id: job.id,
    versionId: job.versionId,
    specialization: job.specialization,
    openingId:
      observedAt === undefined || job.sources.some((s) => s.isDemo)
        ? undefined
        : preferredOpeningSource(job.sources, observedAt)?.id,
    title: job.title,
    company: job.company,
    location: job.location,
    workplace: job.workplace,
    level: job.level,
    salary: job.salary,
    conditions: job.conditions,
    requirements,
    requiredSkills: Array.from(requiredSkills, ([skill, details]) => ({ skill, ...details })),
    publishedAt: job.publishedAt,
    lastValidatedAt: latestSourceCheck(job.sources),
    sources: job.sources.map(({ id, name, publisher, url, freshness, isDemo, employerCheck }) => ({
      id,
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

type SkillRole = Pick<ComparisonJob, "id" | "title" | "company" | "versionId"> & {
  index: number;
};
export type SharedSkill = Pick<
  ComparisonJob["requiredSkills"][number],
  "skill" | "labels" | "labelsZhTw"
> & {
  roles: SkillRole[];
};

export function sharedRequiredSkills(entries: ComparisonEntry[], focus?: string) {
  const bySkill = new Map<string, SharedSkill>();
  let eligible = 0;
  for (const entry of entries) {
    if (entry.state !== "available" || !entry.job.sources.some((source) => !source.isDemo))
      continue;
    eligible++;
    const { id, title, company, versionId, requiredSkills } = entry.job;
    for (const { skill, labels, labelsZhTw, index } of requiredSkills) {
      const role = { id, title, company, versionId, index };
      const existing = bySkill.get(skill);
      if (existing) existing.roles.push(role);
      else bySkill.set(skill, { skill, labels, labelsZhTw, roles: [role] });
    }
  }
  const skills = [...bySkill.values()]
    .filter(({ roles }) => roles.length >= 2)
    .sort(
      (left, right) =>
        Number(right.skill === focus) - Number(left.skill === focus) ||
        right.roles.length - left.roles.length,
    )
    .slice(0, 3);
  return { eligible, skills };
}
