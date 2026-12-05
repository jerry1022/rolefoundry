"use client";
import { useState } from "react";
import { GuardedLink as Link } from "../ui/navigation-guard";
import { useI18n } from "@/lib/i18n";
import { publicCoursePracticeHref } from "@/modules/learning/course-links";
import { courseLessons, matchingCourseLesson } from "@/modules/learning/course-lessons";
import {
  practiceUpdateSchema,
  type InterviewReport,
  type InterviewSession,
} from "@/modules/interview/model";
export function InterviewPracticeTask({
  id,
  item,
  course,
  portfolioHref,
  onRetake,
  progress,
  busy,
  onSave,
}: {
  id: string;
  item: InterviewReport["plan"][number];
  course?: InterviewReport["courses"][number];
  portfolioHref?: string;
  onRetake?: () => void;
  progress: InterviewSession["practice"][string] | undefined;
  busy: boolean;
  onSave: (evidenceUrl: string, reviewed: boolean) => void;
}) {
  const { t, fmt } = useI18n();
  const [url, setUrl] = useState(progress?.evidenceUrl ?? "");
  const valid = practiceUpdateSchema.shape.evidenceUrl.safeParse(url).success;
  const due = !progress?.nextDue || Date.parse(progress.nextDue) <= Date.now();
  const lessonId =
    course &&
    item.lesson &&
    item.lesson === matchingCourseLesson(course.url, courseLessons[item.lesson].skill)
      ? item.lesson
      : undefined;
  const lesson = lessonId ? courseLessons[lessonId] : undefined;
  const lessonPractice = {
    reranking: t(
      "Compare the top five results with and without reranking on ten queries. Record relevance, latency, and one failure.",
    ),
    "agent-evaluation": t(
      "Evaluate two versions of one agent step on five fixed cases. Record the pass rate and explain a failure that would block release.",
    ),
    "python-file-handling": t(
      "Write a Python script that summarizes a text file. Test a normal, empty, and missing file, then document the results.",
    ),
    "sql-database-connection": t(
      "Connect to a local sample database, compare an inner join with a left join, and explain why the row counts differ.",
    ),
    "agent-human-review": t(
      "Add a human approval step to a sample document workflow. Show what happens when someone approves, rejects, or does not respond.",
    ),
  } satisfies Record<keyof typeof courseLessons, string>;
  return (
    <article className="interview-plan" id={id} tabIndex={-1} aria-labelledby={`${id}-description`}>
      <span className="badge">
        {t("Week {number}", { number: item.week })} ·{" "}
        {t("{minutes} minutes", { minutes: item.minutes })}
      </span>
      {lessonId && lesson && course ? (
        <div className="interview-lesson">
          <h4>{t("Recommended lesson")}</h4>
          <p>
            <a href={course.url} target="_blank" rel="noreferrer">
              {t("Open official course outline")}
              <span className="sr-only"> · {t("Opens in a new tab")}</span>
            </a>{" "}
            · {lesson.title} · {t("{minutes} minutes", { minutes: lesson.minutes })}
          </p>
          <p>{lessonPractice[lessonId]}</p>
        </div>
      ) : item.studyMinutes && course ? (
        <p className="muted">
          {t("Study {study} min · Practice {practice} min", {
            study: item.studyMinutes,
            practice: item.minutes - item.studyMinutes,
          })}{" "}
          <a href={course.url} target="_blank" rel="noreferrer">
            {course.title}
          </a>
        </p>
      ) : null}
      <p id={`${id}-description`}>{item.practice}</p>
      <label>
        {t("Private evidence link (optional)")}
        <input
          type="url"
          maxLength={2000}
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="https://"
        />
      </label>
      {!valid && <p role="alert">{t("Use an HTTPS link without embedded credentials.")}</p>}
      <div className="interview-actions">
        <button
          className="button secondary"
          disabled={busy || !valid || url === (progress?.evidenceUrl ?? "")}
          onClick={() => onSave(url, false)}
        >
          {t("Save evidence link")}
        </button>
        <button
          className="button secondary"
          disabled={busy || !valid || !due}
          onClick={() => onSave(url, true)}
        >
          {t("Mark practice reviewed")}
        </button>
      </div>
      {(course || portfolioHref || onRetake) && (
        <div className="interview-actions">
          {course && (
            <Link
              className="button secondary"
              href={publicCoursePracticeHref(course)}
              prefetch={false}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("Practice with this course")}
              <span className="sr-only"> · {t("Opens in a new tab")}</span>
            </Link>
          )}
          {portfolioHref && (
            <Link className="button secondary" href={portfolioHref}>
              {t("Draft a portfolio reference")}
            </Link>
          )}
          {onRetake && (
            <button type="button" className="button secondary" disabled={busy} onClick={onRetake}>
              {lesson
                ? t("Repeat the original core question")
                : t("Retake starting with this skill")}
            </button>
          )}
        </div>
      )}
      {progress?.reviews ? (
        <p className="muted">
          {t("Practice reviews: {count}", { count: progress.reviews })} ·{" "}
          {t("Next review: {date}", { date: fmt.date(progress.nextDue!) })}
        </p>
      ) : null}
    </article>
  );
}
