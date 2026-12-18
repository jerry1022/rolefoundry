import type { Locale } from "@/lib/i18n";
import { companyKey, type CompanyDirectory } from "../jobs/company-directory";
import { skillLabel } from "../skills/model";
import { courseSlug, guideLocales } from "./course-guide";
import { catalogCourseHref } from "./course-referral";
import type { LearningCourse } from "./model";

export function skillDirectoryHref(locale: Locale) {
  return "/courses/by-skill/" + (locale === "en" ? "" : locale.toLowerCase() + "/");
}

export function skillDirectory(guides: Map<string, LearningCourse>, directory: CompanyDirectory) {
  const courses = Array.from(guides).flatMap(([slug, course]) => {
    if (courseSlug(course) !== slug) return [];
    return [
      {
        slug,
        title: course.title,
        languages: guideLocales(course),
        skills: course.skills,
        minutes: course.practice.minutes,
        url: catalogCourseHref(course, "skill_directory"),
      },
    ];
  });
  const covered = new Set(courses.flatMap((course) => course.skills));
  const skills = new Map<string, { id: string; en: string; zh?: string }>();
  const companies = new Map<string, string>();
  const seen = new Set<string>();
  // Ship each recent opening once, even if it maps to several course guides.
  const roles = directory.openings.flatMap((job) => {
    if (!job.recent || seen.has(job.id)) return [];
    const required = job.required.filter((tag) => covered.has(tag.skill));
    if (!required.length) return [];
    seen.add(job.id);
    const key = companyKey(job.company);
    if (!companies.has(key)) companies.set(key, job.company);
    for (const tag of required)
      if (!skills.has(tag.skill))
        skills.set(tag.skill, { id: tag.skill, en: tag.en || skillLabel(tag.skill), zh: tag.zh });
    return [
      {
        id: job.id,
        versionId: job.versionId,
        company: key,
        title: job.title,
        zh: job.translatedTitle,
        confirmed: !!job.employerConfirmed,
        required: required.map(({ skill, index }) => ({ skill, index })),
      },
    ];
  });
  return {
    courses,
    roles,
    skills: Array.from(skills.values()),
    companies: Array.from(companies),
    partial: directory.partial,
  };
}
export type SkillDirectory = ReturnType<typeof skillDirectory>;
export type DirectoryFilter = { skill: string; company: string; confirmed: boolean };
export function directoryMatches(data: SkillDirectory, filter: DirectoryFilter) {
  const roles = data.roles.filter(
    (job) =>
      (!filter.company || job.company === filter.company) && (!filter.confirmed || job.confirmed),
  );
  const ids = new Set<string>(),
    employers = new Set<string>();
  const courses = data.courses.flatMap((course) => {
    const wanted = new Set(
      course.skills.filter((skill) => !filter.skill || filter.skill === skill),
    );
    if (!wanted.size) return [];
    const companies = new Set<string>();
    const bySkill = new Map<string, number>();
    const matches = roles.flatMap((role) => {
      const requirements = role.required.filter((row) => wanted.has(row.skill));
      if (!requirements.length) return [];
      ids.add(role.id);
      employers.add(role.company);
      companies.add(role.company);
      for (const id of new Set(requirements.map((row) => row.skill)))
        bySkill.set(id, (bySkill.get(id) ?? 0) + 1);
      return [{ role, requirement: requirements[0] }];
    });
    if (!matches.length) return [];
    return [
      {
        course,
        example: matches[0],
        employers: companies.size,
        roles: matches.length,
        counts: Array.from(bySkill).sort((a, b) => b[1] - a[1]),
      },
    ];
  });
  courses.sort(
    (a, b) =>
      b.employers - a.employers ||
      b.roles - a.roles ||
      a.course.title.localeCompare(b.course.title, "en"),
  );
  return { courses, roles: ids.size, employers: employers.size };
}
