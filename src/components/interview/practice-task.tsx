"use client";
import { useState } from "react";
import { GuardedLink as Link } from "../ui/navigation-guard";
import { CourseDiscussionLink } from "../learning/course-discussion-link";
import { msg, useI18n } from "@/lib/i18n";
import { lessonPractice } from "@/lib/course-lesson-practice";
import { requiredSkillJobsHref } from "@/modules/jobs/search-link";
import {
  agentEvaluationPracticeHref,
  llmRegressionPracticeHref,
  courseWorkSampleHref,
  publicCoursePracticeHref,
  skillCoursesHref,
} from "@/modules/learning/course-links";
import { courseLessons, matchingCourseLesson } from "@/modules/learning/course-lessons";
import { matchingCourseWorkSample } from "@/modules/learning/course-work-samples";
import { ragPortfolioPathHref } from "@/modules/learning/rag-portfolio-path";
import { skillLabel } from "@/modules/skills/model";
import {
  warmupPracticeReturnFragment,
  type PracticeSource,
} from "@/modules/interview/practice-portfolio";
import {
  practiceUpdateSchema,
  type InterviewReport,
  type InterviewSession,
} from "@/modules/interview/model";
export function InterviewPracticeTask({
  id,
  practiceSource,
  item,
  skill,
  course,
  portfolioHref,
  roleStudyHref,
  returnToDailyHref,
  onRetake,
  progress,
  busy,
  onSave,
}: {
  id: string;
  practiceSource: PracticeSource;
  item: InterviewReport["plan"][number];
  skill?: string;
  course?: InterviewReport["courses"][number];
  portfolioHref?: string;
  roleStudyHref?: string;
  returnToDailyHref?: string;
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
  const showEvaluationPractice =
    process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" &&
    (skill === "evaluation" || lesson?.skill === "evaluation");
  const regressionPractice = lessonId === "model-graded-evals";
  const showRagProject =
    process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" &&
    (skill === "rag" || lesson?.skill === "rag");
  const workSample =
    course &&
    matchingCourseWorkSample(course.url, [course.skill, ...(lesson ? [lesson.skill] : [])]);
  const returnFragment = warmupPracticeReturnFragment(practiceSource);
  const quickPractice = item.minutes >= 30 && item.minutes < 60;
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
          <p>{t(lessonPractice[lessonId])}</p>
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
      {showEvaluationPractice && (
        <div className="interview-lesson">
          <p>
            {regressionPractice
              ? t("Compare two prompt versions and bring one release check back to this question.")
              : t("Check four fictional agent traces and take one regression test idea back to this question.")}
          </p>
          <Link
            className="text-link"
            href={`${regressionPractice ? llmRegressionPracticeHref : agentEvaluationPracticeHref}#${returnFragment}`}
            prefetch={false}
            target="_blank"
            rel="noopener noreferrer"
          >
            {regressionPractice ? t("Practice LLM regression testing") : t("Practice evaluating AI agents")}
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </Link>
        </div>
      )}
      {showRagProject && (
        <div className="interview-lesson">
          <p>
            {t(
              "Compare the same six questions before and after reranking. Use your results and one failure case in your next answer.",
            )}
          </p>
          <Link
            className="text-link"
            href={ragPortfolioPathHref}
            prefetch={false}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("Build a RAG portfolio project")}
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </Link>
          {onRetake && (
            <p className="muted">
              {t(
                "Download a worksheet checkpoint to have your results handy when you repeat the question.",
              )}
            </p>
          )}
        </div>
      )}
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
      {(skill || course || portfolioHref || roleStudyHref || onRetake) && (
        <div className="interview-actions">
          {course && (
            <Link
              className="button secondary"
              href={`${publicCoursePracticeHref(course, undefined, lessonId)}#${returnFragment}`}
              prefetch={false}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("Practice with this course")}
              <span className="sr-only"> · {t("Opens in a new tab")}</span>
            </Link>
          )}
          {course && workSample && (
            <Link
              className="button secondary"
              href={`${courseWorkSampleHref(publicCoursePracticeHref(course))}#${returnFragment}`}
              prefetch={false}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("Build an interview work sample")}
              <span className="sr-only"> · {t("Opens in a new tab")}</span>
            </Link>
          )}
          {skill && (
            <Link
              className="button secondary"
              href={skillCoursesHref(skill, undefined, quickPractice ? "practice-30" : undefined)}
              prefetch={false}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t(
                quickPractice
                  ? msg("Find 30-minute {skill} practice")
                  : msg("Explore {skill} courses"),
                { skill: t(skillLabel(skill)) },
              )}
              <span className="sr-only"> · {t("Opens in a new tab")}</span>
            </Link>
          )}
          {portfolioHref && (
            <Link className="button secondary" href={portfolioHref}>
              {t("Draft a portfolio reference")}
            </Link>
          )}
          {roleStudyHref && (
            <Link className="button secondary" href={roleStudyHref} prefetch={false}>
              {t("Open this role’s study plan")}
            </Link>
          )}
          {onRetake && (
            <button type="button" className="button secondary" disabled={busy} onClick={onRetake}>
              {t("Repeat the original core question")}
            </button>
          )}
        </div>
      )}
      {returnToDailyHref && !busy && (
        <p>
          <Link className="text-link" href={returnToDailyHref} prefetch={false}>
            {t("Back to today's actions")}
          </Link>
        </p>
      )}
      {course && <CourseDiscussionLink courseUrl={course.url} />}
      {progress?.reviews ? (
        <>
          <p className="muted">
            {t("Practice reviews: {count}", { count: progress.reviews })}
            {progress.nextDue && (
              <> · {t("Next review: {date}", { date: fmt.date(progress.nextDue) })}</>
            )}
          </p>
          {skill && (
            <Link
              className="text-link"
              href={requiredSkillJobsHref(skill)}
              prefetch={false}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("Find roles requiring {skill}", { skill: t(skillLabel(skill)) })}
              <span className="sr-only"> · {t("Opens in a new tab")}</span>
            </Link>
          )}
        </>
      ) : null}
    </article>
  );
}
