import { z } from "zod";
import type { PublishedJob } from "./model";

const requirementIndexPattern = /^(?:0|[1-9][0-9]{0,2})$/;
const postingRequirementHash = /^#requirement-([0-9a-f-]{36})-(\d{1,3})$/i;

export function publishedRequirementAnchor(job: Pick<PublishedJob, "versionId">, index: number) {
  return `requirement-${job.versionId}-${index}`;
}

export function publicRoleRequirementHref(
  job: Pick<PublishedJob, "id" | "versionId">,
  index: number,
) {
  return `/roles/${job.id}/#${publishedRequirementAnchor(job, index)}`;
}

export function isPostingRequirementHash(value: string) {
  const match = postingRequirementHash.exec(value);
  return Boolean(
    match && z.uuid().safeParse(match[1]).success && requirementIndexPattern.test(match[2]),
  );
}

export function requirementPracticeHref(
  job: Pick<PublishedJob, "id" | "versionId">,
  index: number,
  practiceSearch?: string,
) {
  const href = requirementExerciseHref("/warmup/", job, index);
  return practiceSearch ? `${href}&${practiceSearch}` : href;
}

export function requirementExerciseHref(
  path: string,
  job: Pick<PublishedJob, "id" | "versionId">,
  index: number,
) {
  return `${path}?${new URLSearchParams({ job: job.id, version: job.versionId, requirement: String(index) })}`;
}

export function requirementTargetJobId(params: Pick<URLSearchParams, "getAll">) {
  const ids = params.getAll("job");
  const versions = params.getAll("version");
  const indexes = params.getAll("requirement");
  if (
    ids.length !== 1 ||
    versions.length !== 1 ||
    indexes.length !== 1 ||
    !z.uuid().safeParse(versions[0]).success ||
    !requirementIndexPattern.test(indexes[0])
  )
    return;
  return z.uuid().safeParse(ids[0]).data;
}

export function interviewRequirementTarget(
  params: Pick<URLSearchParams, "get" | "getAll" | "has">,
) {
  if (params.has("session") || params.has("application")) return null;
  const id = requirementTargetJobId(params);
  const versionId = params.get("version");
  if (!id || !versionId) return null;
  return {
    id: id.toLowerCase(),
    versionId: versionId.toLowerCase(),
    index: Number(params.get("requirement")),
  };
}

export function interviewRequirementSignInHref(search: string) {
  if (search.length > 4096) return null;
  const target = interviewRequirementTarget(new URLSearchParams(search));
  if (!target) return null;
  return `/account/?${new URLSearchParams({
    returnInterviewRequirement: "1",
    job: target.id,
    version: target.versionId,
    requirement: String(target.index),
  })}`;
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
    !requirementIndexPattern.test(requirements[0])
  )
    return null;
  const index = Number(requirements[0]);
  return index < job.requirements.length ? index : null;
}
