"use client";

import { catalogCourseHref } from "@/modules/learning/course-referral";
import { courseFollowUp } from "@/lib/course-follow-up";

import Link from "next/link";
import { useState } from "react";
import { downloadFile } from "@/lib/download-file";
import { useI18n } from "@/lib/i18n";
import { localizedJobText, type PublishedJob } from "@/modules/jobs/model";
import {
  publicRoleRequirementHref,
  requirementPracticeHref,
} from "@/modules/jobs/requirement-focus";
import { coursePracticeHref, skillCoursesHref } from "@/modules/learning/course-links";
import { localizedCourseText, type LearningCourse } from "@/modules/learning/model";
import { relatedUntaggedExercises } from "@/modules/learning/course-openings";
import { fitPracticeSession } from "@/modules/learning/practice-selection";
import { labelsForLocale, skillLabel } from "@/modules/skills/model";
import styles from "./course-openings.module.css";

export function CoursePracticeSession({
  jobs,
  courses,
}: {
  jobs: PublishedJob[];
  courses: LearningCourse[];
}) {
  const { t, locale } = useI18n();
  const [selected, setSelected] = useState("");
  const [minutes, setMinutes] = useState(30);
  const role = jobs.find((job) => job.versionId === selected);
  const name = (job: PublishedJob) =>
    [job.company, localizedJobText(job, locale).title, job.location].filter(Boolean).join(" · ");
  return (
    <details className={styles.session}>
      <summary>{t("Plan one practice session for a job")}</summary>
      <label>
        {t("Target job from these results")}
        <select
          className="text-input"
          value={role?.versionId ?? ""}
          onChange={(e) => setSelected(e.currentTarget.value)}
        >
          <option value="">{t("Choose a job to plan your practice")}</option>
          {jobs.map((job) => (
            <option value={job.versionId} key={job.id}>
              {name(job)}
            </option>
          ))}
        </select>
      </label>
      {role && (
        <>
          <h3>{name(role)}</h3>
          <label>
            {t("Time for exercises only")}
            <select
              className="text-input"
              value={minutes}
              onChange={(e) => setMinutes(Number(e.currentTarget.value))}
            >
              {[15, 30, 45, 60, 90, 120, 180, 240].map((n) => (
                <option key={n} value={n}>
                  {t("{minutes} minutes", { minutes: n })}
                </option>
              ))}
            </select>
          </label>
          <SessionPlan job={role} name={name(role)} courses={courses} minutes={minutes} />
        </>
      )}
    </details>
  );
}

function SessionPlan({
  job,
  name,
  courses,
  minutes,
}: {
  job: PublishedJob;
  name: string;
  courses: LearningCourse[];
  minutes: number;
}) {
  const { t, locale } = useI18n();
  const plan = fitPracticeSession(job.requirements, courses, minutes);
  type Focus = { skill: string; index: number };
  function label({ skill, index }: Focus) {
    const item = job.requirements[index];
    return skillLabel(
      skill,
      labelsForLocale(locale, { en: item.skillLabels, zhTw: item.skillLabelsZhTw }),
    );
  }
  const tab = <span className="sr-only"> · {t("Opens in a new tab")}</span>;
  const headline = t("{used} of {limit} min · {count} of {total} required skill tags", {
    used: plan.minutes,
    limit: minutes,
    count: plan.matched,
    total: plan.required,
  });
  const note = t(
    "Uses exercises from your shortlist to match the most distinct required tags within your time. Course study time is separate. Check prerequisites before starting.",
  );
  const later = t("Leave for another session");
  const outside = t("Missing from your shortlist");
  const untagged = t("Read these untagged requirements separately");
  const optional = courses.flatMap((course) =>
    relatedUntaggedExercises(course, [job]).map((item) => ({
      ...item,
      title: t("Optional practice outside the time plan · {course} · {minutes} min", {
        course: course.title,
        minutes: course.practice.minutes,
      }),
    })),
  );
  const steps = plan.steps.map(({ course, targets }) => ({
    course,
    title: course.title + " · " + t("{minutes} minutes", { minutes: course.practice.minutes }),
    text: localizedCourseText(course, locale),
    followUp: courseFollowUp(course),
    targets: targets.map((item) => ({
      ...item,
      title: t("Practice {skill} for this opening", { skill: label(item) }),
      href: coursePracticeHref(requirementPracticeHref(job, item.index), course, item.skill),
    })),
  }));
  function download() {
    const absolute = (path: string) => new URL(path, window.location.origin).href;
    const lines = [
      name,
      headline,
      note,
      "",
      ...steps.flatMap(({ title, course, text, followUp, targets }) => [
        "[ ] " + title,
        course.url,
        text.practicePrompt,
        text.completionCriteria,
        ...(followUp ? [t("RoleFoundry interview follow-up"), t(followUp)] : []),
        ...targets.flatMap((item) => [item.title, absolute(item.href)]),
        "",
      ]),
      ...(plan.later.length ? [later, ...plan.later.map(label), ""] : []),
      ...(plan.outside.length
        ? [
            outside,
            ...plan.outside.map(
              (item) => label(item) + " · " + absolute(skillCoursesHref(item.skill, job.location)),
            ),
            "",
          ]
        : []),
      ...(plan.untagged.length
        ? [
            untagged,
            ...plan.untagged.flatMap((index) => [
              absolute(publicRoleRequirementHref(job, index)),
              ...optional
                .filter((item) => item.index === index)
                .flatMap((item) => [item.title, absolute(item.practice)]),
            ]),
            "",
          ]
        : []),
    ];
    downloadFile("rolefoundry-practice-session.txt", lines.join("\n"), "text/plain;charset=utf-8");
  }
  return (
    <>
      <p className="muted">{note}</p>
      <p role="status">
        <strong>{headline}</strong>
      </p>
      {!steps.length && (
        <p>
          {plan.shortest === null
            ? t("No required skill tags match your saved courses for this job.")
            : t("The shortest matching exercise takes {minutes} minutes.", {
                minutes: plan.shortest,
              })}
        </p>
      )}
      {steps.map(({ course, title, text, followUp, targets }) => (
        <div key={course.id} className={styles.step}>
          <h4>{title}</h4>
          <p lang={text.lang}>{text.practicePrompt}</p>
          <p lang={text.lang} className="muted">
            {text.completionCriteria}
          </p>
          {followUp && (
            <p>
              <strong>{t("RoleFoundry interview follow-up")}</strong> {t(followUp)}
            </p>
          )}
          <a
            className="text-link"
            href={catalogCourseHref(course, "course_practice")}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("Open official resource ↗")}
            {tab}
          </a>
          {targets.map((item) => (
            <Link
              key={item.skill}
              prefetch={false}
              className="text-link"
              href={item.href}
              target="_blank"
              rel="noopener noreferrer"
            >
              {item.title}
              {tab}
            </Link>
          ))}
        </div>
      ))}
      {plan.later.length > 0 && (
        <p>
          <strong>{later}</strong> · {plan.later.map(label).join(", ")}
        </p>
      )}
      {plan.outside.length > 0 && (
        <div>
          <h4>{outside}</h4>
          {plan.outside.map((item) => (
            <Link
              key={item.skill}
              prefetch={false}
              className="text-link"
              href={skillCoursesHref(item.skill, job.location)}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("Find courses for {skill}", { skill: label(item) })}
              {tab}
            </Link>
          ))}
        </div>
      )}
      {plan.untagged.length > 0 && (
        <div>
          <h4>{untagged}</h4>
          {plan.untagged.map((index) => (
            <div key={index} className={styles.excerpt}>
              <Link
                className="text-link"
                href={publicRoleRequirementHref(job, index)}
                prefetch={false}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span lang="en">{job.requirements[index].text}</span>
                {tab}
              </Link>
              {optional
                .filter((item) => item.index === index)
                .map((item) => (
                  <Link
                    key={item.practice}
                    className="text-link"
                    prefetch={false}
                    href={item.practice}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {item.title}
                    {tab}
                  </Link>
                ))}
            </div>
          ))}
        </div>
      )}
      {(steps.length > 0 || optional.length > 0) && (
        <button className="button secondary" type="button" onClick={download}>
          {t("Download practice session (TXT)")}
        </button>
      )}
    </>
  );
}
