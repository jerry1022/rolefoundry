import type { Locale } from "@/lib/i18n";
import { companyKey, type CompanyOpening } from "../jobs/company-directory";
import { publicRoleRequirementHref, requirementPracticeHref } from "../jobs/requirement-focus";
import { courseLessons, matchingCourseLesson } from "./course-lessons";
import { coursePracticeHref } from "./course-links";
import type { LearningCourse } from "./model";
import type { CourseCatalog } from "./ports";
import { isReviewedDeepLearningCourse } from "./role-resources";

export const guideSlug = /^(?=.{1,80}$)[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function courseSlug(course: LearningCourse) {
  if (!isReviewedDeepLearningCourse(course)) return null;
  const slug = /^https:\/\/www\.deeplearning\.ai\/(?:courses|specializations)\/([^/]+)\/?$/.exec(
    course.url,
  )?.[1];
  return slug && guideSlug.test(slug) ? slug : null;
}

export function guideLocales(course: LearningCourse) {
  return (["en", "zh-TW", "ja"] as const).filter(
    (locale) => locale === "en" || !!course.translations?.[locale],
  );
}

export function guidePath(slug: string, locale: Locale) {
  return `/courses/jobs/${slug}/` + (locale === "en" ? "" : locale.toLowerCase() + "/");
}

export function courseGuideHref(course: LearningCourse, locale: Locale) {
  const slug = courseSlug(course);
  return slug && guidePath(slug, guideLocales(course).includes(locale) ? locale : "en");
}

export function shareGuide(origin: string, slug: string, locale: Locale) {
  const url = new URL(guidePath(slug, locale), origin);
  url.search = "utm_source=rolefoundry_share&utm_medium=referral&utm_campaign=course_jobs";
  return url.href;
}

// Use the public catalog for both page resolution and discovery. Never decide that
// a course is missing from a partial scan, or choose between ambiguous URLs.
export async function loadGuides(catalog: Pick<CourseCatalog, "list">) {
  const guides = new Map<string, LearningCourse>();
  const ambiguous = new Set<string>();
  const cursors = new Set<string>();
  let cursor: string | undefined, revision: number | undefined, dictionary: number | undefined;
  for (let i = 0; i < 10; i++) {
    const page = await catalog.list(cursor ? { cursor } : {});
    if (
      revision !== undefined &&
      (page.revision !== revision || page.dictionaryVersion !== dictionary)
    )
      break;
    revision = page.revision;
    dictionary = page.dictionaryVersion;
    for (const course of page.data) {
      const slug = courseSlug(course);
      if (!slug || ambiguous.has(slug)) continue;
      if (guides.has(slug) && guides.get(slug)?.versionId !== course.versionId) {
        guides.delete(slug);
        ambiguous.add(slug);
      } else guides.set(slug, course);
    }
    if (!page.nextCursor) return guides;
    if (cursors.has(page.nextCursor)) break;
    cursors.add(page.nextCursor);
    cursor = page.nextCursor;
  }
  throw new Error("Incomplete public course catalog");
}

export function courseExamples(course: LearningCourse, openings: CompanyOpening[]) {
  const matches = openings
    .flatMap((role) => {
      const tags = role.required.filter((tag) => course.skills.includes(tag.skill));
      return tags.length ? [{ role, tags }] : [];
    })
    .sort((a, b) => b.tags.length - a.tags.length || Number(b.role.recent) - Number(a.role.recent));
  const seen = new Set<string>();
  const examples = [];
  for (const { role, tags } of matches) {
    const key = companyKey(role.company);
    if (seen.has(key)) continue;
    seen.add(key);
    if (examples.length === 4) continue;
    const { skill, index } = tags[0];
    const lesson = matchingCourseLesson(course.url, skill);
    examples.push({
      lesson: lesson ? courseLessons[lesson] : undefined,
      company: role.company,
      title: role.title,
      translatedTitle: role.translatedTitle,
      location: role.location,
      recent: role.recent,
      tags,
      href: publicRoleRequirementHref(role, index),
      practice: coursePracticeHref(requirementPracticeHref(role, index), course, skill, lesson),
    });
  }
  return { examples, employers: seen.size, jobs: matches.length };
}
