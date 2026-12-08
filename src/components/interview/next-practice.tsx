import { useI18n } from "@/lib/i18n";
import {
  interviewPracticeWorkshop,
  practiceLessonId,
  reportPracticeSchedule,
} from "@/modules/interview/next-actions";
import type { InterviewSession, QuestionId } from "@/modules/interview/model";
import { sessionQuestions } from "@/modules/interview/questions";
import { courseLessons } from "@/modules/learning/course-lessons";
import { InterviewWorkshopLink } from "./workshop-link";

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
  onRetake: (questionId: QuestionId) => void;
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

  return (
    <section className="interview-next-practice" aria-labelledby="next-report-practice">
      <h3 id="next-report-practice">{t("Next practice")}</h3>
      {improvement && (
        <div>
          <h4>{t("What to strengthen")}</h4>
          <p>{improvement}</p>
        </div>
      )}
      <p>{item.practice}</p>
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
      {course && (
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
      )}
      {prompt && (
        <details>
          <summary>{t("Interview question for this practice")}</summary>
          <p>{prompt}</p>
        </details>
      )}
      <div className="interview-actions">
        <button type="button" className="button primary" onClick={() => onFocus(index)}>
          {t("Open next practice")}
        </button>
        {workshop && (
          <InterviewWorkshopLink
            className="button secondary"
            workshop={workshop}
            source={{ sessionId: session.id, taskIndex: index }}
          />
        )}
        {question && (progress?.reviews || progress?.evidenceUrl) ? (
          <button
            type="button"
            className="button secondary"
            disabled={busy}
            onClick={() => onRetake(question.id)}
          >
            {t("Repeat the original core question")}
          </button>
        ) : null}
      </div>
    </section>
  );
}
