import { lessonRetakeCriteria } from "@/lib/course-lesson-practice";
import { useI18n } from "@/lib/i18n";
import type { InterviewSession, QuestionId } from "@/modules/interview/model";
import { interviewPracticeHref } from "@/modules/interview/practice-portfolio";
import { sessionQuestions } from "@/modules/interview/questions";
import { courseLessons, matchingCourseLesson } from "@/modules/learning/course-lessons";
import { GuardedLink as Link } from "../ui/navigation-guard";
import { InterviewAgentRetakeEvidence, type AgentRetakeEvidence } from "./agent-retake-evidence";
import { InterviewRagRetakeEvidence, type RagRetakeEvidence } from "./rag-retake-evidence";

export function InterviewRetakePractice({
  previous,
  current,
  questionId,
  ragEvidence,
  agentEvidence,
}: {
  previous: InterviewSession;
  current: InterviewSession;
  questionId: QuestionId;
  ragEvidence?: RagRetakeEvidence;
  agentEvidence?: AgentRetakeEvidence;
}) {
  const { t } = useI18n();
  if (
    current.state !== "active" ||
    current.retake_mode !== "same" ||
    current.retake_of !== previous.id ||
    previous.state !== "completed" ||
    !previous.report
  )
    return null;
  const earlier = sessionQuestions(previous).find((question) => question.id === questionId);
  const question = sessionQuestions(current).find((entry) => entry.id === questionId);
  if (!earlier || !question || earlier.prompt !== question.prompt) return null;

  const { plan, courses } = previous.report;
  const tasks = plan.flatMap((task, index) => {
    const sameFollowup =
      task.answerRef === `${questionId}-followup` && earlier.followup === question.followup;
    if (!sameFollowup && task.answerRef !== questionId) return [];
    const course = courses.find((entry) => entry.id === task.courseId);
    const lesson =
      course &&
      task.lesson &&
      task.lesson === matchingCourseLesson(course.url, courseLessons[task.lesson].skill)
        ? task.lesson
        : undefined;
    const evidenceUrl = previous.practice[String(index)]?.evidenceUrl;
    return lesson || evidenceUrl ? [{ index, task, lesson, evidenceUrl }] : [];
  });
  const showBenchmark = ragEvidence && question.skill === "rag";
  if (!tasks.length && !showBenchmark) return null;
  return (
    <>
      {tasks.length > 0 && (
        <details className="notice">
          <summary>{t("Use your work sample in this answer")}</summary>
          <p>{t("Describe a concrete baseline and what changed.")}</p>
          <ul>
            {tasks.map(({ index, task, lesson, evidenceUrl }) => (
              <li key={index}>
                <p>{task.practice}</p>
                {lesson && (
                  <p>
                    <span lang="en">{courseLessons[lesson].title}</span> ·{" "}
                    {t(lessonRetakeCriteria[lesson])}
                  </p>
                )}
                <div className="interview-actions">
                  {evidenceUrl && (
                    <a href={evidenceUrl} target="_blank" rel="noopener noreferrer">
                      {t("Open saved work sample")}
                      <span className="sr-only"> · {t("Opens in a new tab")}</span>
                    </a>
                  )}
                  <Link
                    href={interviewPracticeHref(previous.id, index)}
                    prefetch={false}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t("Open original practice task")}
                    <span className="sr-only"> · {t("Opens in a new tab")}</span>
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}
      {agentEvidence &&
        question.skill === "evaluation" &&
        tasks.some(({ lesson }) => lesson === "agent-evaluation") && (
          <InterviewAgentRetakeEvidence key={current.id} {...agentEvidence} />
        )}
      {showBenchmark && <InterviewRagRetakeEvidence key={current.id} {...ragEvidence} />}
    </>
  );
}
