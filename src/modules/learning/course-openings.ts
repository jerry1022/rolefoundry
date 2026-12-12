import { rankedExampleRoles } from "../jobs/example-shortlist";
import { locationMatches } from "../jobs/location";
import type { PublishedJob } from "../jobs/model";
import { searchSkills } from "../jobs/search-skills";
import { coursePracticeHref } from "./course-links";
import type { LearningCourse } from "./model";
import { isReviewedDeepLearningCourse } from "./role-resources";
import { requirementPracticeHref } from "../jobs/requirement-focus";

/** One role contributes at most once per course even when it has several overlapping requirements. */
export function compareCourseOpenings(
  courses: LearningCourse[],
  jobs: PublishedJob[],
  location: string,
  asOf: number,
) {
  const { eligible, total } = searchSkills(jobs, asOf);
  const sample = eligible.filter(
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
    return { course, count: matches.length, examples };
  });
  return { total, filtered: sample.length, rows, sample };
}
