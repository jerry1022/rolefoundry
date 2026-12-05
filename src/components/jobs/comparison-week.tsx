"use client";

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

export function ComparisonWeek({
  topics,
  loading,
}: {
  topics: ComparisonStudyTopic[];
  loading: boolean;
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
        ({ label, course, studyMinutes, partialCourse, practiceMinutes, practiceHref }) => [
          label,
          ...(course
            ? [
                studyLabel(partialCourse, studyMinutes),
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
    <details className="comparison-week">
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
            studyMinutes,
            partialCourse,
            practiceMinutes,
            practiceHref,
          }) => (
            <li key={skill}>
              <h2>{label}</h2>
              {course && (
                <p>
                  {studyLabel(partialCourse, studyMinutes)}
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
      <button className="button secondary" type="button" disabled={loading} onClick={download}>
        {t("Download this week’s plan")}
      </button>
    </details>
  );
}
