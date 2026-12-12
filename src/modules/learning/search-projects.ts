import type { PublishedJob } from "../jobs/model";
import { courseWorkSamplesForRequirement, type CourseWorkSample } from "./course-work-samples";

type Example = { job: PublishedJob; index: number };

/** Use the first explicit mandatory match per project per eligible role, independent of skill tags. */
export function searchProjects(eligible: PublishedJob[]) {
  const groups = new Map<CourseWorkSample, Example[]>();
  for (const job of eligible) {
    const matched = new Set<CourseWorkSample>();
    for (const [index, requirement] of job.requirements.entries()) {
      if (requirement.priority !== "mandatory") continue;
      for (const project of courseWorkSamplesForRequirement(requirement)) {
        if (matched.has(project)) continue;
        matched.add(project);
        const examples = groups.get(project) ?? [];
        examples.push({ job, index });
        groups.set(project, examples);
      }
    }
  }
  return Array.from(groups, ([id, examples]) => ({ id, examples })).sort(
    (a, b) => b.examples.length - a.examples.length || a.id.localeCompare(b.id),
  );
}
