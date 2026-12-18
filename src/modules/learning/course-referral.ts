import type { LearningCourse } from "./model";
import { isReviewedDeepLearningCourse } from "./role-resources";

export const guideSlug = /^(?=.{1,80}$)[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function courseSlug(course: LearningCourse) {
  const slug = /^https:\/\/www\.deeplearning\.ai\/(?:courses|specializations)\/([^/]+)\/?$/.exec(
    course.url,
  )?.[1];
  return slug && guideSlug.test(slug) && isReviewedDeepLearningCourse(course) ? slug : null;
}

/** Public course links only. Never modify saved identifiers or add visitor information. */
export function catalogCourseHref(
  course: LearningCourse,
  campaign:
    | "course_catalog"
    | "company_skills"
    | "course_jobs"
    | "course_study_invite"
    | "skill_directory"
    | "city_jobs"
    | "role_learning"
    | "role_comparison"
    | "weekly_study"
    | "course_practice"
    | "course_picker"
    | "role_checklist" = "course_catalog",
) {
  if (!courseSlug(course)) return course.url;
  const url = new URL(course.url);
  url.search = new URLSearchParams({
    utm_source: "rolefoundry",
    utm_medium: "referral",
    utm_campaign: campaign,
  }).toString();
  return url.href;
}
