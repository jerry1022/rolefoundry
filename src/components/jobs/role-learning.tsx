"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n";
import type { PublishedJob } from "@/modules/jobs/model";
import { createCourseClient } from "@/modules/learning/adapters/http-client";
import { coursePracticeHref } from "@/modules/learning/course-links";
import { localizedCourseText } from "@/modules/learning/model";
import {
  loadRequirementCourses,
  loadRoleCourses,
  requirementCourseMatches,
  roleSkillTopics,
} from "@/modules/learning/role-resources";
import { labelsForLocale, skillLabel } from "@/modules/skills/model";

const catalog = createCourseClient();
type Resources = {
  bySkill: Awaited<ReturnType<typeof loadRoleCourses>>;
  byRequirement: Awaited<ReturnType<typeof loadRequirementCourses>>;
};
export function RoleLearning({ job }: { job: PublishedJob }) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<Resources | null>(null);
  const topics = useMemo(() => roleSkillTopics(job.requirements), [job.requirements]);
  const namedTopics = useMemo(() => requirementCourseMatches(job.requirements), [job.requirements]);
  const includesPreferred = namedTopics.some(
    ({ requirementIndex }) => job.requirements[requirementIndex].priority === "preferred",
  );

  useEffect(() => {
    if (!open || (!topics.length && !namedTopics.length) || results) return;
    const controller = new AbortController();
    const deadline = AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)]);
    void Promise.all([
      loadRoleCourses(catalog, topics, deadline),
      loadRequirementCourses(catalog, namedTopics, deadline),
    ]).then(([bySkill, byRequirement]) => {
      if (!controller.signal.aborted) setResults({ bySkill, byRequirement });
    });
    return () => controller.abort();
  }, [open, topics, namedTopics, results]);

  if (!topics.length && !namedTopics.length) return null;
  const namedCourses =
    results?.byRequirement.flatMap(({ key, requirementIndex, course }) =>
      course ? [{ key, requirementIndex, course }] : [],
    ) ?? [];
  const namedCourseIds = new Set(namedCourses.map(({ course }) => course.id));
  return (
    <details
      className="panel public-role-learning"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        {includesPreferred ? t("Courses for this role") : t("Courses for required skills")}
      </summary>
      <p className="muted">
        {t(
          "Explore reviewed DeepLearning.AI courses for selected requirements. Use the exercises to build examples for an interview.",
        )}
      </p>
      {open && !results && <p role="status">{t("Checking courses for this role…")}</p>}
      {namedCourses.map(({ key, requirementIndex, course }) => {
        const practice = localizedCourseText(course, locale);
        const requirement = job.requirements[requirementIndex];
        const warmup = `/warmup/?job=${job.id}&version=${job.versionId}&requirement=${requirementIndex}`;
        return (
          <section className="role-learning-topic" key={key}>
            <h3>
              <a className="text-link" href={course.url} target="_blank" rel="noopener noreferrer">
                {course.title}
                <span className="sr-only"> · {t("Opens in a new tab")}</span>
              </a>
            </h3>
            {requirement.priority === "preferred" && (
              <p className="muted">{t("Preferred by the employer")}</p>
            )}
            <blockquote className="role-learning-requirement">{requirement.text}</blockquote>
            <p lang={practice.lang}>{practice.practicePrompt}</p>
            <Link
              className="text-link"
              prefetch={false}
              href={coursePracticeHref(warmup, course, { topic: key })}
            >
              {t("Practice with this course")}
              <span className="sr-only"> · {course.title}</span>
            </Link>
          </section>
        );
      })}
      {results && !topics.length && !namedCourses.length && (
        <p className="muted">
          {t("No reviewed DeepLearning.AI course was found in this preview.")}
        </p>
      )}
      {topics.map(({ skill, requirementIndex }) => {
        const requirement = job.requirements[requirementIndex];
        const labels = labelsForLocale(locale, {
          en: requirement.skillLabels,
          zhTw: requirement.skillLabelsZhTw,
        });
        const label = skillLabel(skill, labels);
        const result = results?.bySkill.find((entry) => entry.skill === skill);
        const courses = result?.courses.filter((course) => !namedCourseIds.has(course.id)) ?? [];
        const featured = courses[0];
        const practice = featured && localizedCourseText(featured, locale);
        const practiceHref = `/warmup/?job=${job.id}&version=${job.versionId}&requirement=${requirementIndex}`;
        return (
          <section className="role-learning-topic" key={skill}>
            <h3>{label}</h3>
            {result?.failed && (
              <p className="muted">
                {t("Course suggestions could not be checked for this skill.")}
              </p>
            )}
            {result && !result.failed && !result.courses.length && (
              <p className="muted">
                {t("No reviewed DeepLearning.AI course was found in this preview.")}
              </p>
            )}
            {!!courses.length && (
              <ul>
                {courses.map((course) => {
                  const minutes = course.officialMinutes ?? course.editorialMinutes;
                  return (
                    <li key={course.id}>
                      <a
                        className="text-link"
                        href={course.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {course.title}
                        <span className="sr-only"> · {t("Opens in a new tab")}</span>
                      </a>
                      <p className="muted">
                        {t(course.difficulty)}
                        {minutes !== null && (
                          <>
                            {" "}
                            ·{" "}
                            {course.officialMinutes === null
                              ? t("{n} editorial estimated minutes", { n: minutes })
                              : t("{n} official minutes", { n: minutes })}
                          </>
                        )}
                      </p>
                      <div className="role-learning-actions">
                        <Link
                          className="text-link"
                          prefetch={false}
                          href={coursePracticeHref(practiceHref, course, skill)}
                        >
                          {t("Practice with this course")}
                          <span className="sr-only"> · {course.title}</span>
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {practice && (
              <p>
                <strong>{t("Practice prompt")}</strong>{" "}
                <span lang={practice.lang}>{practice.practicePrompt}</span>
              </p>
            )}
            <div className="role-learning-actions">
              <Link
                className="text-link"
                prefetch={false}
                href={`/courses/?${new URLSearchParams({ skill })}`}
              >
                {t("Explore {skill} courses", { skill: label })}
              </Link>
              <Link className="text-link" prefetch={false} href={practiceHref}>
                {t("Practice this requirement")}
              </Link>
            </div>
          </section>
        );
      })}
    </details>
  );
}
