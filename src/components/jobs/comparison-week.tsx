"use client";

import { catalogCourseHref } from "@/modules/learning/course-referral";
import "./study-week.css";
import { GuardedLink as Link } from "../ui/navigation-guard";
import { useEffect, useId, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { lessonPractice, lessonPracticeCriteria } from "@/lib/course-lesson-practice";
import {
  comparisonDeadlinePlan,
  comparisonWeekBudgets,
  planComparisonWeek,
  type ComparisonStudyTopic,
  type ComparisonWeekBudget,
} from "@/modules/learning/comparison-week";
import type {
  Application,
  ApplicationStudy,
  ApplicationStudyUpdate,
} from "@/modules/applications/model";
import { studyExerciseKey, trackedStudyPracticeHref } from "@/modules/learning/role-study-link";
import { courseWorkSampleHref } from "@/modules/learning/course-links";
import { courseWorkSample } from "@/modules/learning/course-work-samples";
import { ragPortfolioPathHref } from "@/modules/learning/rag-portfolio-path";
import { localizedCourseText } from "@/modules/learning/model";

export type TrackedStudyProgress = {
  applicationId: string;
  value?: ApplicationStudy;
  followUps: Application["followUps"];
  initialDeadlineId?: string;
  busy: boolean;
  update: (input: ApplicationStudyUpdate) => void;
};

function exerciseKey(step: ReturnType<typeof planComparisonWeek>[number]) {
  const [, query] = step.practiceHref.split("?", 2);
  const params = new URLSearchParams(query);
  const version = params.get("version");
  const requirement = params.get("requirement");
  if (!version || requirement === null) return null;
  return studyExerciseKey(version, requirement, step.course?.versionId, step.lessonId);
}

export function WeeklyStudyPlan({
  topics,
  loading,
  interviewHref,
  trackerHref,
  ragProjectHref,
  focusSkill,
  anchorId,
  open,
  onToggle,
  progress,
}: {
  topics: ComparisonStudyTopic[];
  loading: boolean;
  interviewHref?: string;
  trackerHref?: string;
  ragProjectHref?: string;
  focusSkill?: string;
  anchorId?: string;
  open?: boolean;
  onToggle?: (open: boolean) => void;
  progress?: TrackedStudyProgress;
}) {
  const { t, locale } = useI18n();
  const id = useId();
  const [localBudget, setLocalBudget] = useState<ComparisonWeekBudget>(60);
  const [deadlineId, setDeadlineId] = useState(progress?.initialDeadlineId ?? "");
  const budget = progress?.value?.budgetMinutes ?? localBudget;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!deadlineId || open === false) return;
    const refresh = () => setNow(Date.now());
    refresh();
    const timer = window.setInterval(refresh, 15_000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [deadlineId, open]);
  const deadlines = progress?.followUps
    .filter((item) => !item.completed && Date.parse(item.dueAt) > now)
    .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
  const deadline = deadlines?.find((item) => item.id === deadlineId);
  const suggestion = deadline ? comparisonDeadlinePlan(deadline.dueAt, now) : null;
  const takeaway = t(
    "Save one example, its test result and a trade-off you can explain in an interview.",
  );
  const timeLabel = (minutes: number) => t("{minutes} minutes", { minutes });
  const studyLabel = (partial: boolean, minutes: number) =>
    partial
      ? t("Study a section · {minutes} min", { minutes })
      : t("Study the course · {minutes} min", { minutes });
  const practiceLabel = (minutes: number) => t("Hands-on practice · {minutes} min", { minutes });
  const coverageLabel = (coverage: NonNullable<ComparisonStudyTopic["coverage"]>) =>
    t("Required by {count} of {total} available roles", {
      count: coverage.required,
      total: coverage.total,
    });
  const rehearsalQuestion = (skill: string) =>
    t("How did you use {skill}, what did you measure, and what would you change next?", {
      skill,
    });
  const plan = planComparisonWeek(topics, budget, focusSkill).map((step) => {
    const sampleHref =
      step.course && courseWorkSample(step.course)
        ? courseWorkSampleHref(step.practiceHref)
        : undefined;
    const key = progress && !loading ? exerciseKey(step) : null;
    return {
      ...step,
      exerciseKey: key,
      sampleHref,
      completed: key !== null && (progress?.value?.completedExercises.includes(key) ?? false),
      exercise: step.lessonId
        ? {
            lang: locale,
            practicePrompt: t(lessonPractice[step.lessonId]),
            completionCriteria: t(lessonPracticeCriteria),
          }
        : step.course
          ? localizedCourseText(step.course, locale)
          : null,
      question: step.coverage || step.lesson ? rehearsalQuestion(step.label) : null,
    };
  });
  const tracked = plan.filter((step) => step.exerciseKey !== null);
  const remaining = tracked.filter((step) => !step.completed);
  const next = remaining[0];
  const rehearsal = next ?? plan[0];

  function download() {
    const lines = [
      "RoleFoundry",
      t("This week’s study plan"),
      timeLabel(budget),
      "",
      ...plan.flatMap(
        ({
          label,
          course,
          lesson,
          studyMinutes,
          partialCourse,
          practiceMinutes,
          practiceHref,
          practiceRoleTitle,
          coverage,
          exercise,
          question,
        }) => [
          label,
          ...(coverage ? [coverageLabel(coverage)] : []),
          ...(practiceRoleTitle ? [t("Practice for {role}", { role: practiceRoleTitle })] : []),
          ...(course && exercise
            ? [
                lesson
                  ? `${timeLabel(studyMinutes)} · ${lesson.title}`
                  : studyLabel(partialCourse, studyMinutes),
                course.title,
                course.url,
                exercise.practicePrompt,
                ...(coverage || lesson
                  ? [t("Completion criteria"), exercise.completionCriteria]
                  : []),
              ]
            : []),
          practiceLabel(practiceMinutes),
          new URL(
            `${process.env.NEXT_PUBLIC_BASE_PATH || ""}${practiceHref}`,
            window.location.origin,
          ).href,
          takeaway,
          ...(question ? [t("Interview rehearsal question"), question] : []),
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
    <details
      className="comparison-week"
      id={anchorId}
      open={open}
      onToggle={(event) => onToggle?.(event.currentTarget.open)}
    >
      <summary>{t("This week’s study plan")}</summary>
      <div className="comparison-week-controls">
        <label htmlFor={id}>{t("Time you have this week")}</label>
        <select
          id={id}
          value={budget}
          disabled={progress?.busy}
          onChange={(event) => {
            const next = comparisonWeekBudgets.find(
              (minutes) => String(minutes) === event.target.value,
            );
            if (!next) return;
            if (progress) progress.update({ budgetMinutes: next });
            else setLocalBudget(next);
          }}
        >
          {comparisonWeekBudgets.map((minutes) => (
            <option key={minutes} value={minutes}>
              {timeLabel(minutes)}
            </option>
          ))}
        </select>
      </div>
      {progress && !!deadlines?.length && (
        <div className="comparison-week-controls">
          <label htmlFor={`${id}-deadline`}>{t("Plan around a scheduled follow-up")}</label>
          <select
            id={`${id}-deadline`}
            value={deadline?.id ?? ""}
            onChange={(event) => {
              setNow(Date.now());
              setDeadlineId(event.target.value);
            }}
          >
            <option value="">{t("Choose a preparation deadline")}</option>
            {deadlines.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title} ·{" "}
                {new Date(item.dueAt).toLocaleString(locale, {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </option>
            ))}
          </select>
          {suggestion?.kind === "weekly" && (
            <button
              type="button"
              className="button secondary"
              disabled={progress.busy || suggestion.budget === budget}
              onClick={() => progress.update({ budgetMinutes: suggestion.budget })}
            >
              {t("Use the suggested {minutes}-minute plan", { minutes: suggestion.budget })}
            </button>
          )}
        </div>
      )}
      {suggestion?.kind === "imminent" && (
        <p className="notice">
          {t("Your follow-up is less than five minutes away. Review one result you can explain.")}
        </p>
      )}
      {progress && suggestion?.kind === "rehearsal" && rehearsal && (
        <div className="notice">
          <p>
            {t(
              "Pick one example. Say what you did, what happened, and one thing you would change.",
            )}
          </p>
          <Link
            className="button secondary"
            href={trackedStudyPracticeHref(rehearsal.practiceOnlyHref, progress.applicationId)}
            prefetch={false}
          >
            {t("Start a {minutes}-minute rehearsal", { minutes: suggestion.minutes })} ·{" "}
            {rehearsal.label}
          </Link>
        </div>
      )}
      {progress && tracked.length > 0 && (
        <div className="comparison-week-controls">
          <span role="status">
            {t("{completed} of {total} exercises complete", {
              completed: tracked.length - remaining.length,
              total: tracked.length,
            })}
          </span>
          {next && (
            <Link
              className="button secondary"
              href={trackedStudyPracticeHref(
                next.practiceHref,
                progress.applicationId,
                next.exerciseKey,
              )}
              prefetch={false}
            >
              {t("Open the next exercise")} · {next.label}
            </Link>
          )}
        </div>
      )}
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
            coverage,
            exercise,
            question,
            exerciseKey,
            sampleHref,
            completed,
          }) => (
            <li key={`${skill}:${practiceHref}`}>
              <h2>{label}</h2>
              {coverage && <p className="muted">{coverageLabel(coverage)}</p>}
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
                    href={progress ? course.url : catalogCourseHref(course, "weekly_study")}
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
                <Link
                  className="text-link"
                  href={
                    progress
                      ? trackedStudyPracticeHref(practiceHref, progress.applicationId, exerciseKey)
                      : practiceHref
                  }
                  prefetch={false}
                >
                  {t("Practice this requirement")}
                </Link>
              </p>
              {sampleHref && (
                <p>
                  <Link
                    className="text-link"
                    href={
                      progress
                        ? trackedStudyPracticeHref(sampleHref, progress.applicationId)
                        : sampleHref
                    }
                    prefetch={false}
                  >
                    {t("Build an interview work sample")}
                  </Link>
                </p>
              )}
              {(coverage || lesson) && exercise && (
                <>
                  <p>
                    <strong>{t("Practice prompt")}</strong>{" "}
                    <span lang={exercise.lang}>{exercise.practicePrompt}</span>
                  </p>
                  <p>
                    <strong>{t("Completion criteria")}</strong>{" "}
                    <span lang={exercise.lang}>{exercise.completionCriteria}</span>
                  </p>
                </>
              )}
              {question && (
                <p>
                  <strong>{t("Interview rehearsal question")}</strong> {question}
                </p>
              )}
              {progress && exerciseKey && (
                <label className="comparison-week-completion">
                  <input
                    type="checkbox"
                    checked={completed}
                    disabled={progress.busy}
                    onChange={(event) =>
                      progress.update({
                        exerciseKey,
                        completed: event.currentTarget.checked,
                      })
                    }
                  />
                  {t("Exercise complete")}
                  <span className="sr-only"> · {label}</span>
                </label>
              )}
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
        {process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" &&
          (ragProjectHref || topics.some(({ skill }) => skill === "rag")) && (
            <Link
              className="text-link"
              href={ragProjectHref ?? ragPortfolioPathHref}
              prefetch={false}
            >
              {t("Build a RAG portfolio project")}
            </Link>
          )}
        {trackerHref && (
          <Link className="text-link" href={trackerHref} prefetch={false}>
            {t("Open in application tracker")}
          </Link>
        )}
      </div>
    </details>
  );
}
