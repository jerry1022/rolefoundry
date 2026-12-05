"use client";

import "./study-week.css";
import Link from "next/link";
import { useId, useState } from "react";
import { useI18n } from "@/lib/i18n";
import {
  comparisonWeekBudgets,
  planComparisonWeek,
  type ComparisonStudyTopic,
  type ComparisonWeekBudget,
} from "@/modules/learning/comparison-week";
import { localizedCourseText } from "@/modules/learning/model";

export function WeeklyStudyPlan({
  topics,
  loading,
  interviewHref,
  anchorId,
}: {
  topics: ComparisonStudyTopic[];
  loading: boolean;
  interviewHref?: string;
  anchorId?: string;
}) {
  const { t, locale } = useI18n();
  const id = useId();
  const [budget, setBudget] = useState<ComparisonWeekBudget>(60);
  const plan = planComparisonWeek(topics, budget);
  const takeaway = t(
    "Save one example, its test result and a trade-off you can explain in an interview.",
  );
  const timeLabel = (minutes: number) => t("{minutes} minutes", { minutes });
  const studyLabel = (partial: boolean, minutes: number) =>
    partial
      ? t("Study a section · {minutes} min", { minutes })
      : t("Study the course · {minutes} min", { minutes });
  const practiceLabel = (minutes: number) => t("Hands-on practice · {minutes} min", { minutes });

  function download() {
    const lines = [
      "RoleFoundry",
      t("This week’s study plan"),
      timeLabel(budget),
      "",
      ...plan.flatMap(
        ({ label, course, lesson, studyMinutes, partialCourse, practiceMinutes, practiceHref }) => [
          label,
          ...(course
            ? [
                lesson
                  ? `${timeLabel(studyMinutes)} · ${lesson.title}`
                  : studyLabel(partialCourse, studyMinutes),
                course.title,
                course.url,
                localizedCourseText(course, locale).practicePrompt,
              ]
            : []),
          practiceLabel(practiceMinutes),
          new URL(
            `${process.env.NEXT_PUBLIC_BASE_PATH || ""}${practiceHref}`,
            window.location.origin,
          ).href,
          takeaway,
          "",
        ],
      ),
      ...(interviewHref
        ? [
            t("Mock interview for this role"),
            new URL(
              `${process.env.NEXT_PUBLIC_BASE_PATH || ""}${interviewHref}`,
              window.location.origin,
            ).href,
          ]
        : []),
    ];
    const url = URL.createObjectURL(
      new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "rolefoundry-weekly-study.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <details className="comparison-week" id={anchorId}>
      <summary>{t("This week’s study plan")}</summary>
      <div className="comparison-week-controls">
        <label htmlFor={id}>{t("Time you have this week")}</label>
        <select
          id={id}
          value={budget}
          onChange={(event) => {
            const next = comparisonWeekBudgets.find(
              (minutes) => String(minutes) === event.target.value,
            );
            if (next) setBudget(next);
          }}
        >
          {comparisonWeekBudgets.map((minutes) => (
            <option key={minutes} value={minutes}>
              {timeLabel(minutes)}
            </option>
          ))}
        </select>
      </div>
      <ol className="comparison-week-steps" aria-busy={loading}>
        {plan.map(
          ({
            skill,
            label,
            course,
            lesson,
            studyMinutes,
            partialCourse,
            practiceMinutes,
            practiceHref,
          }) => (
            <li key={`${skill}:${practiceHref}`}>
              <h2>{label}</h2>
              {course && (
                <p>
                  {lesson ? (
                    <>
                      <span lang="en">{lesson.title}</span> · {timeLabel(studyMinutes)}
                    </>
                  ) : (
                    studyLabel(partialCourse, studyMinutes)
                  )}
                  {" · "}
                  <a
                    className="text-link"
                    href={course.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span lang="en">{course.title}</span>
                    <span className="sr-only"> · {t("Opens in a new tab")}</span>
                  </a>
                </p>
              )}
              <p>
                {practiceLabel(practiceMinutes)}
                {" · "}
                <Link className="text-link" href={practiceHref} prefetch={false}>
                  {t("Practice this requirement")}
                </Link>
              </p>
            </li>
          ),
        )}
      </ol>
      <p className="muted">{takeaway}</p>
      <div className="comparison-week-controls">
        <button className="button secondary" type="button" disabled={loading} onClick={download}>
          {t("Download this week’s plan")}
        </button>
        {interviewHref && (
          <Link className="text-link" href={interviewHref} prefetch={false}>
            {t("Mock interview for this role")}
          </Link>
        )}
      </div>
    </details>
  );
}
