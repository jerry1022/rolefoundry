import type { PublishedJob } from "./model";

export function requirementPracticeHref(
  job: Pick<PublishedJob, "id" | "versionId">,
  index: number,
) {
  return `/warmup/?${new URLSearchParams({ job: job.id, version: job.versionId, requirement: String(index) })}`;
}

/** Preferred-only searches exclude skills that the same posting also marks mandatory. */
export function publishedSkillRequirementIndex(
  job: Pick<PublishedJob, "requirements">,
  skill: string,
  priority: PublishedJob["requirements"][number]["priority"],
) {
  if (
    priority === "preferred" &&
    job.requirements.some((r) => r.priority === "mandatory" && r.skills.includes(skill))
  )
    return null;
  const index = job.requirements.findIndex(
    (r) => r.priority === priority && r.skills.includes(skill),
  );
  return index < 0 ? null : index;
}

/** A requirement index identifies the same text only within its published version. */
export function publishedRequirementIndex(params: URLSearchParams, job: PublishedJob) {
  const versions = params.getAll("version");
  const requirements = params.getAll("requirement");
  if (
    versions.length !== 1 ||
    versions[0] !== job.versionId ||
    requirements.length !== 1 ||
    !/^(?:0|[1-9][0-9]{0,2})$/.test(requirements[0])
  )
    return null;
  const index = Number(requirements[0]);
  return index < job.requirements.length ? index : null;
}
