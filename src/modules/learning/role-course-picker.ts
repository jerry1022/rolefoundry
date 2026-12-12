import type { PublishedJob } from "../jobs/model";
import { requirementPracticeHref } from "../jobs/requirement-focus";
import { coursePracticeHref } from "./course-links";
import { matchingCourseLesson } from "./course-lessons";
import type { CourseCatalog } from "./ports";
import {
  courseMatchesRequirement,
  requirementCourseMatches,
  requirementCourseTeachingSkill,
  roleCourses,
} from "./role-resources";

export function practiceRequirement(
  requirement: PublishedJob["requirements"][number],
  index: number,
) {
  const topics = requirementCourseMatches([requirement]).map(({ topic }) => topic);
  return { requirement, index, topics, skills: [...new Set(requirement.skills)] };
}

export function practiceRequirements(job: PublishedJob) {
  return job.requirements.flatMap((requirement, index) =>
    requirement.priority === "mandatory" ? [practiceRequirement(requirement, index)] : [],
  );
}

export type PracticeRequirement = ReturnType<typeof practiceRequirements>[number];

// Look up only the chosen public topic or tag. Never send the job, local filters or free text.
export async function courseForTarget(
  catalog: Pick<CourseCatalog, "list">,
  job: Pick<PublishedJob, "id" | "versionId">,
  target: PracticeRequirement,
  choice: number,
  signal: AbortSignal,
) {
  const topic = target.topics[choice];
  const skill = target.skills[choice - target.topics.length];
  const practice = requirementPracticeHref(job, target.index);
  if (topic) {
    const page = await catalog.list({ q: topic.query }, signal);
    const course = page.data.find((entry) =>
      courseMatchesRequirement(entry, target.requirement, topic.key),
    );
    if (!course) return null;
    const teachingSkill = requirementCourseTeachingSkill(topic.key);
    const lesson = teachingSkill ? matchingCourseLesson(course.url, teachingSkill) : undefined;
    return {
      course,
      lesson,
      href: coursePracticeHref(practice, course, { topic: topic.key }, lesson),
    };
  }
  if (!skill) return null;
  const [course] = await roleCourses(catalog, skill, signal, 1);
  if (!course) return null;
  const lesson = matchingCourseLesson(course.url, skill);
  return { course, lesson, href: coursePracticeHref(practice, course, skill, lesson) };
}
