import type { Locale } from "@/lib/i18n";
import { companyKey, type CompanyOpening } from "../jobs/company-directory";
import { catalogLocationMatches } from "../jobs/location";
import { querySchema, type JobQuery } from "../jobs/model";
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

export type CourseOpening = Omit<CompanyOpening, "direct" | "publishedAt">;
export type GuideFilters = {
  skill?: string;
  location?: string;
  workplace?: JobQuery["workplace"];
  salary?: boolean;
  employerConfirmed?: boolean;
};

// Project once on the server. Only send openings and requirement tags for this
// course, without duplicating the practice URLs or every employer's source data.
export function courseOpenings(course: LearningCourse, openings: CompanyOpening[]) {
  const rows: CourseOpening[] = [];
  const seen = new Set<string>();
  for (const role of openings) {
    const required = role.required.filter((tag) => course.skills.includes(tag.skill));
    if (!required.length || seen.has(role.id)) continue;
    seen.add(role.id);
    const {
      id,
      versionId,
      company,
      title,
      translatedTitle,
      location,
      workplace,
      recent,
      employerCheck,
      employerConfirmed,
      salaryDisclosed,
    } = role;
    rows.push({
      id,
      versionId,
      company,
      title,
      translatedTitle,
      location,
      workplace,
      recent,
      employerCheck,
      employerConfirmed,
      salaryDisclosed,
      required,
    });
  }
  return rows.sort(
    (a, b) => b.required.length - a.required.length || Number(b.recent) - Number(a.recent),
  );
}

// The existing catalog and feed support one required skill. Never silently
// turn a multi-skill course into an unrelated, site-wide subscription.
export function guideJobQuery(course: LearningCourse, filters: GuideFilters): JobQuery | null {
  const requiredSkill =
    filters.skill || (course.skills.length === 1 ? course.skills[0] : undefined);
  if (!requiredSkill || !course.skills.includes(requiredSkill)) return null;
  const parsed = querySchema.safeParse({
    requiredSkill,
    location: filters.location?.trim() || undefined,
    workplace: filters.workplace,
    salaryDisclosure: filters.salary ? "stated" : undefined,
    freshness: filters.employerConfirmed ? "employer-confirmed" : undefined,
  });
  return parsed.success ? parsed.data : null;
}

export function courseExamples(
  course: LearningCourse,
  openings: CourseOpening[],
  filters: GuideFilters = {},
  extra = 0,
) {
  const leading: CourseOpening[] = [],
    more: CourseOpening[] = [];
  const companies = new Set<string>();
  const location = filters.location?.trim();
  for (const row of openings) {
    if (filters.skill && !row.required.some((tag) => tag.skill === filters.skill)) continue;
    if (location && !catalogLocationMatches(row.location ?? "", location)) continue;
    if (filters.workplace && filters.workplace !== row.workplace) continue;
    if (filters.salary && !row.salaryDisclosed) continue;
    if (filters.employerConfirmed && !row.employerConfirmed) continue;
    const key = companyKey(row.company);
    if (!companies.has(key)) leading.push(row);
    else more.push(row);
    companies.add(key);
  }
  const preview = Math.min(4, leading.length);
  const examples = [...leading, ...more].slice(0, preview + extra).map((role) => {
    const tag = role.required.find((item) => item.skill === filters.skill) ?? role.required[0];
    const { skill, index } = tag;
    const lesson = matchingCourseLesson(course.url, skill);
    return {
      ...role,
      tag,
      lesson: lesson ? courseLessons[lesson] : undefined,
      href: publicRoleRequirementHref(role, index),
      practice: coursePracticeHref(requirementPracticeHref(role, index), course, skill, lesson),
    };
  });
  return { examples, employers: companies.size, jobs: leading.length + more.length };
}
