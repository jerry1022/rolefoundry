import type { LearningCourse } from "./model";
import { isReviewedDeepLearningCourse } from "./role-resources";

/** Outbound catalog CTAs only. Never modify saved identifiers or add visitor information. */
export function catalogCourseHref(
  course: LearningCourse,
  campaign:
    | "course_catalog"
    | "company_skills"
    | "course_jobs"
    | "course_study_invite"
    | "skill_directory"
    | "city_jobs"
    | "role_checklist" = "course_catalog",
) {
  if (!isReviewedDeepLearningCourse(course)) return course.url;
  const url = new URL(course.url);
  if (
    url.origin !== "https://www.deeplearning.ai" ||
    !/^\/(courses|specializations)\/[a-z0-9-]+\/?$/.test(url.pathname) ||
    url.search ||
    url.hash
  )
    return course.url;
  url.search = new URLSearchParams({
    utm_source: "rolefoundry",
    utm_medium: "referral",
    utm_campaign: campaign,
  }).toString();
  return url.href;
}
