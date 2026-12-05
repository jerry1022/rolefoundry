import type { PublishedJob } from "../jobs/model";
import type { LearningCourse } from "./model";
import type { CourseCatalog } from "./ports";

export type RoleSkillTopic = {
  skill: string;
  requirementIndex: number;
};

export function roleSkillTopics(requirements: PublishedJob["requirements"]): RoleSkillTopic[] {
  const topics = new Map<string, RoleSkillTopic>();
  for (const [requirementIndex, requirement] of requirements.entries()) {
    if (requirement.priority !== "mandatory") continue;
    for (const skill of requirement.skills) {
      if (!topics.has(skill)) topics.set(skill, { skill, requirementIndex });
      if (topics.size === 3) return [...topics.values()];
    }
  }
  return [...topics.values()];
}

const officialCourseHosts = new Set([
  "www.deeplearning.ai",
  "deeplearning.ai",
  "learn.deeplearning.ai",
]);
export function isReviewedDeepLearningCourse(course: LearningCourse) {
  const url = new URL(course.url);
  return (
    course.providerId === "deeplearning-ai" &&
    !course.source.isDemo &&
    course.availability === "available" &&
    url.protocol === "https:" &&
    !url.username &&
    !url.password &&
    !url.port &&
    officialCourseHosts.has(url.hostname)
  );
}

export async function roleCourses(
  courses: Pick<CourseCatalog, "list">,
  skill: string,
  signal: AbortSignal,
) {
  const resources = new Map<string, LearningCourse>();
  let cursor: string | undefined;
  for (let pageIndex = 0; pageIndex < 2; pageIndex++) {
    signal.throwIfAborted();
    const page = await courses.list({ skill, ...(cursor ? { cursor } : {}) }, signal);
    for (const course of page.data) {
      if (course.skills.includes(skill) && isReviewedDeepLearningCourse(course))
        resources.set(course.id, course);
      if (resources.size === 2) return [...resources.values()];
    }
    if (!page.nextCursor) break;
    cursor = page.nextCursor;
  }
  return [...resources.values()];
}

export async function loadRoleCourses(
  catalog: Pick<CourseCatalog, "list">,
  topics: readonly { skill: string }[],
  signal: AbortSignal,
) {
  return Promise.all(
    topics.map(async ({ skill }) => {
      try {
        return { skill, courses: await roleCourses(catalog, skill, signal), failed: false };
      } catch {
        return { skill, courses: [], failed: true };
      }
    }),
  );
}
