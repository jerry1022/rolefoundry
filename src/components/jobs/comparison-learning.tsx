"use client";

import { catalogCourseHref } from "@/modules/learning/course-referral";
import { useDetailsOpen } from "./use-details-open";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { requirementPracticeHref } from "@/modules/jobs/requirement-focus";
import { comparisonStudyId, type SharedSkill } from "@/modules/jobs/comparison";
import { createCourseClient } from "@/modules/learning/adapters/http-client";
import { skillCoursesHref } from "@/modules/learning/course-links";
import { localizedCourseText } from "@/modules/learning/model";
import { loadRoleCourses, studyCoursePreviewLimit } from "@/modules/learning/role-resources";
import { labelsForLocale, skillLabel } from "@/modules/skills/model";
import { WeeklyStudyPlan } from "./comparison-week";

const catalog = createCourseClient();

export function ComparisonLearning({
  skills,
  eligible,
  initiallyOpen = false,
  savedTotal,
}: {
  skills: SharedSkill[];
  eligible: number;
  initiallyOpen?: boolean;
  savedTotal?: number;
}) {
  const { t, locale } = useI18n();
  const { details, open, setOpen } = useDetailsOpen(initiallyOpen);
  const [practiceTargets, setPracticeTargets] = useState<Record<string, string>>({});
  const [results, setResults] = useState<Awaited<ReturnType<typeof loadRoleCourses>> | null>(null);

  useEffect(() => {
    if (!open || !skills.length || results) return;
    const controller = new AbortController();
    const deadline = AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)]);
    void loadRoleCourses(catalog, skills, deadline, studyCoursePreviewLimit).then((courses) => {
      if (!controller.signal.aborted) setResults(courses);
    });
    return () => controller.abort();
  }, [open, skills, results]);

  if (eligible < 2) return null;
  const topics = skills.map(({ skill, roles, labels, labelsZhTw }) => {
    const label = skillLabel(skill, labelsForLocale(locale, { en: labels, zhTw: labelsZhTw }));
    const result = results?.find((entry) => entry.skill === skill);
    const course =
      result &&
      [...result.courses].sort(
        (left, right) =>
          (left.officialMinutes ?? left.editorialMinutes ?? Infinity) -
          (right.officialMinutes ?? right.editorialMinutes ?? Infinity),
      )[0];
    const practiceRole = roles.find(({ id }) => id === practiceTargets[skill]) ?? roles[0];
    return {
      skill,
      label,
      roles,
      result,
      course,
      courses: result?.courses,
      coverage: { required: roles.length, total: eligible },
      practiceRole,
      practiceRoleTitle: practiceRole.title,
      practiceHref: requirementPracticeHref(practiceRole, practiceRole.index),
    };
  });
  return (
    <details
      ref={details}
      className="panel comparison-learning"
      id={savedTotal ? undefined : comparisonStudyId}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        {savedTotal
          ? t("Practice for saved roles · {count} of {total} included", {
              count: eligible,
              total: savedTotal,
            })
          : t("Study for multiple roles")}
      </summary>
      {savedTotal !== undefined && (
        <p className="muted">
          {t(
            "Includes only loaded roles matching your saved versions. Up to three shared mandatory skills are shown. Each role counts once per skill.",
          )}
        </p>
      )}
      {skills.length === 0 ? (
        <p>{t("These roles have no shared tagged requirements.")}</p>
      ) : (
        <p className="muted">
          {savedTotal
            ? t("Choose a role for each skill to tailor the practice links in your plan.")
            : t("Start with skills required by the most roles in this comparison.")}
        </p>
      )}
      {open && skills.length > 0 && !results && (
        <p role="status">{t("Checking DeepLearning.AI courses…")}</p>
      )}
      {topics.length > 0 && (
        <>
          <div className="comparison-learning-grid comparison-practice-targets">
            {topics.map(({ skill, label, roles, practiceRole }) => (
              <label key={skill}>
                {t("Role for {skill} practice", { skill: label })}
                <select
                  value={practiceRole.id}
                  onChange={(event) => {
                    const id = event.target.value;
                    setPracticeTargets((targets) => ({ ...targets, [skill]: id }));
                  }}
                >
                  {roles.map((role) => (
                    <option key={role.id} value={role.id}>
                      {role.title} · {role.company}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <WeeklyStudyPlan topics={topics} loading={!results} />
        </>
      )}
      <div className="comparison-learning-grid">
        {topics.map(({ skill, label, roles, result, course, practiceHref }) => {
          const minutes = course?.officialMinutes ?? course?.editorialMinutes;
          const prompt = course && localizedCourseText(course, locale);
          return (
            <section key={skill} className="comparison-learning-topic">
              <h2>{label}</h2>
              <p>
                {t("Required by {count} of {total} available roles", {
                  count: roles.length,
                  total: eligible,
                })}
              </p>
              <ul className="comparison-learning-roles">
                {roles.map((role) => (
                  <li key={role.id}>
                    <Link className="text-link" href={`/roles/${role.id}/`} prefetch={false}>
                      <span lang="en">
                        {role.title} · {role.company}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              {result?.failed && (
                <p>{t("Course suggestions could not be checked for this skill.")}</p>
              )}
              {result && !result.failed && !course && (
                <p>{t("No reviewed DeepLearning.AI course was found in this preview.")}</p>
              )}
              {course && (
                <div className="comparison-learning-course">
                  <a
                    className="text-link"
                    href={catalogCourseHref(course, "role_comparison")}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span lang="en">{course.title}</span>
                    <span className="sr-only"> · {t("Opens in a new tab")}</span>
                  </a>
                  {minutes != null && (
                    <p className="muted">
                      {t(
                        course.officialMinutes === null
                          ? "{n} editorial estimated minutes"
                          : "{n} official minutes",
                        { n: minutes },
                      )}
                    </p>
                  )}
                  {prompt?.practicePrompt && (
                    <p>
                      <strong>{t("Practice prompt")}</strong>{" "}
                      <span lang={prompt.lang}>{prompt.practicePrompt}</span>
                    </p>
                  )}
                </div>
              )}
              <div className="comparison-learning-actions">
                <Link className="text-link" prefetch={false} href={skillCoursesHref(skill)}>
                  {t("Explore {skill} courses", { skill: label })}
                </Link>
                <Link className="text-link" prefetch={false} href={practiceHref}>
                  {t("Practice this requirement")}
                </Link>
              </div>
            </section>
          );
        })}
      </div>
      {!!results?.some((result) => result.failed) && (
        <button className="button secondary" onClick={() => setResults(null)}>
          {t("Retry course suggestions")}
        </button>
      )}
    </details>
  );
}
