"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n";
import type { PublishedJob } from "@/modules/jobs/model";
import { createCourseClient } from "@/modules/learning/adapters/http-client";
import { coursePracticeHref } from "@/modules/learning/course-links";
import { localizedCourseText } from "@/modules/learning/model";
import { loadRoleCourses, roleSkillTopics } from "@/modules/learning/role-resources";
import { labelsForLocale, skillLabel } from "@/modules/skills/model";

const catalog = createCourseClient();
type SkillResources = Awaited<ReturnType<typeof loadRoleCourses>>;
export function RoleLearning({ job }: { job: PublishedJob }) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<SkillResources | null>(null);
  const topics = useMemo(() => roleSkillTopics(job.requirements), [job.requirements]);

  useEffect(() => {
    if (!open || !topics.length || results) return;
    const controller = new AbortController();
    const deadline = AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)]);
    void loadRoleCourses(catalog, topics, deadline).then((loaded) => {
      if (!controller.signal.aborted) setResults(loaded);
    });
    return () => controller.abort();
  }, [open, topics, results]);

  if (!topics.length) return null;
  return (
    <details
      className="panel public-role-learning"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>{t("Courses for required skills")}</summary>
      <p className="muted">
        {t(
          "Explore reviewed DeepLearning.AI courses for selected requirements. Use the exercises to build examples for an interview.",
        )}
      </p>
      {open && !results && <p role="status">{t("Checking courses for this role…")}</p>}
      {topics.map(({ skill, requirementIndex }) => {
        const requirement = job.requirements[requirementIndex];
        const labels = labelsForLocale(locale, {
          en: requirement.skillLabels,
          zhTw: requirement.skillLabelsZhTw,
        });
        const label = skillLabel(skill, labels);
        const result = results?.find((entry) => entry.skill === skill);
        const featured = result?.courses[0];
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
            {!!result?.courses.length && (
              <ul>
                {result.courses.map((course) => {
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
