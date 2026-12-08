import { useI18n } from "@/lib/i18n";
import {
  interviewPracticeWorkshop,
  practiceLessonId,
  reportPracticeSchedule,
} from "@/modules/interview/next-actions";
import type { InterviewSession, QuestionId } from "@/modules/interview/model";
import { sessionQuestions } from "@/modules/interview/questions";
import { courseLessons } from "@/modules/learning/course-lessons";
import { publicCoursePracticeHref } from "@/modules/learning/course-links";
import {
  practicePortfolioHref,
  warmupPracticeReturnFragment,
} from "@/modules/interview/practice-portfolio";
import { GuardedLink as Link } from "../ui/navigation-guard";
import { InterviewWorkshopLink, workshopPracticePrompts } from "./workshop-link";

export function InterviewNextPractice({
  session,
  now,
  busy,
  onFocus,
  onRetake,
}: {
  session: InterviewSession;
  now: number;
  busy: boolean;
  onFocus: (index: number) => void;
  onRetake: (questionId: QuestionId, index: number) => void;
}) {
  const { t, fmt } = useI18n();
  const report = session.report;
  const next = reportPracticeSchedule(session)[0];
  if (!report || !next) return null;

  const { item, index, due } = next;
  const question = sessionQuestions(session).find(
    ({ id }) => id === item.answerRef.replace(/-followup$/, ""),
  );
  const improvement = report.feedback.reviews.find(
    ({ answerRef }) => answerRef === item.answerRef,
  )?.improvement;
  const prompt = item.answerRef.endsWith("-followup") ? question?.followup : question?.prompt;
  const course = report.courses.find(({ id }) => id === item.courseId);
  const lessonId = practiceLessonId(item, course);
  const workshop =
    process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true"
      ? interviewPracticeWorkshop(question?.skill, lessonId)
      : undefined;
  const progress = session.practice[String(index)];
  const source = { sessionId: session.id, taskIndex: index };

  return (
    <section className="interview-next-practice" aria-labelledby="next-report-practice">
      <h3 id="next-report-practice">{t("Next practice")}</h3>
      {improvement && (
        <div>
          <h4>{t("What to strengthen")}</h4>
          <p>{improvement}</p>
        </div>
      )}
      <p className="muted">
        {course && item.studyMinutes
          ? t("Study {study} min · Practice {practice} min", {
              study: item.studyMinutes,
              practice: item.minutes - item.studyMinutes,
            })
          : t("{minutes} minutes", { minutes: item.minutes })}
        {due > now && (
          <> · {t("Next review: {date}", { date: fmt.date(new Date(due).toISOString()) })}</>
        )}
      </p>
      <div className="interview-next-practice-steps">
        {course && (
          <section>
            <h4>{t("Review the course")}</h4>
            <p>
              <a className="text-link" href={course.url} target="_blank" rel="noopener noreferrer">
                {course.title}
                <span className="sr-only"> · {t("Opens in a new tab")}</span>
              </a>
              {lessonId && (
                <>
                  {" "}
                  · <span lang="en">{courseLessons[lessonId].title}</span>
                </>
              )}
            </p>
          </section>
        )}
        <section>
          <h4>{t("Apply it in practice")}</h4>
          <p>{item.practice}</p>
          {workshop && <p>{t(workshopPracticePrompts[workshop])}</p>}
          <div className="interview-actions">
            <button type="button" className="button primary" onClick={() => onFocus(index)}>
              {t("Open next practice")}
            </button>
            {workshop ? (
              <InterviewWorkshopLink
                className="button secondary"
                workshop={workshop}
                source={source}
              />
            ) : course && process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" ? (
              <Link
                className="button secondary"
                href={`${publicCoursePracticeHref(course, undefined, lessonId)}#${warmupPracticeReturnFragment(source)}`}
                prefetch={false}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("Practice with this course")}
                <span className="sr-only"> · {t("Opens in a new tab")}</span>
              </Link>
            ) : null}
            {course && progress?.evidenceUrl && (
              <Link className="button secondary" href={practicePortfolioHref(session.id, index)}>
                {t("Draft a portfolio reference")}
              </Link>
            )}
          </div>
        </section>
        {prompt && (
          <section>
            <h4>{t("Rehearse this answer")}</h4>
            <details>
              <summary>{t("Interview question for this practice")}</summary>
              <p>{prompt}</p>
            </details>
            {question && (progress?.reviews || progress?.evidenceUrl) ? (
              <div className="interview-actions">
                <button
                  type="button"
                  className="button secondary"
                  disabled={busy}
                  onClick={() => onRetake(question.id, index)}
                >
                  {t("Repeat the original core question")}
                </button>
              </div>
            ) : null}
          </section>
        )}
      </div>
    </section>
  );
}
