import type { PublishedJob } from "./model";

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
