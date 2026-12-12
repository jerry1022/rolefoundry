import { rankedExampleRoles } from "../jobs/example-shortlist";
import { locationMatches } from "../jobs/location";
import type { PublishedJob } from "../jobs/model";
import { searchSkills } from "../jobs/search-skills";
import { coursePracticeHref } from "./course-links";
import type { LearningCourse } from "./model";
import {
  isReviewedDeepLearningCourse,
  requirementMatchesCourseTopic,
  reviewedCourseTopics,
} from "./role-resources";
import { requirementPracticeHref } from "../jobs/requirement-focus";

/** Text-only leads are separate from required tag counts and time allocations. */
export function relatedUntaggedExercises(course: LearningCourse, jobs: PublishedJob[]) {
  const keys = reviewedCourseTopics(course);
  if (!keys.length) return [];
  return jobs.flatMap((job) =>
    job.requirements.flatMap((requirement, index) => {
      if (requirement.priority !== "mandatory" || requirement.skills.length) return [];
      const topic = keys.find((key) => requirementMatchesCourseTopic(requirement, key));
      if (!topic) return [];
      return [
        {
          job,
          index,
          practice: coursePracticeHref(requirementPracticeHref(job, index), course, { topic }),
        },
      ];
    }),
  );
}

/** One role contributes at most once per course even when it has several overlapping requirements. */
export function compareCourseOpenings(
  courses: LearningCourse[],
  jobs: PublishedJob[],
  location: string,
  asOf: number,
  saved?: readonly Pick<PublishedJob, "id" | "versionId">[],
) {
  const { eligible } = searchSkills(jobs, asOf);
  const versions = saved && new Map(saved.map((row) => [row.id, row.versionId]));
  const current = versions
    ? eligible.filter((job) => versions.get(job.id) === job.versionId)
    : eligible;
  const updated = versions
    ? eligible.filter((job) => versions.has(job.id) && versions.get(job.id) !== job.versionId).length
    : 0;
  const sample = current.filter(
    (job) => !location.trim() || locationMatches(job.location ?? "", location),
  );
  const rows = courses.filter(isReviewedDeepLearningCourse).map((course) => {
    const matches = rankedExampleRoles(sample, new Set(course.skills), asOf);
    const examples = matches.slice(0, 3).map(({ job, exampleIndex, matches, recent }) => ({
      job,
      index: exampleIndex,
      skill: matches[0],
      recent,
      practice: coursePracticeHref(requirementPracticeHref(job, exampleIndex), course, matches[0]),
    }));
    return {
      course,
      count: matches.length,
      examples,
      related: relatedUntaggedExercises(course, sample),
    };
  });
  return { total: current.length, updated, filtered: sample.length, rows, sample };
}
