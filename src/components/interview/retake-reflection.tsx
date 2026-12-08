import { InterviewAgentRetakeEvidence, type AgentRetakeEvidence } from "./agent-retake-evidence";
import { lessonRetakeCriteria } from "@/lib/course-lesson-practice";
import { InterviewRagRetakeEvidence, type RagRetakeEvidence } from "./rag-retake-evidence";
import { courseLessons } from "@/modules/learning/course-lessons";
import { useI18n } from "@/lib/i18n";
import { GuardedLink as Link } from "../ui/navigation-guard";
import type { InterviewSession } from "@/modules/interview/model";
import { sameQuestionReflections } from "@/modules/interview/retake-reflection";
import {
  interviewPracticeHref,
  interviewReflectionId,
  practicePortfolioHref,
} from "@/modules/interview/practice-portfolio";

export function InterviewRetakeReflection({
  previous,
  current,
  ragEvidence,
  agentEvidence,
}: {
  previous: InterviewSession;
  current: InterviewSession;
  ragEvidence?: RagRetakeEvidence;
  agentEvidence?: AgentRetakeEvidence;
}) {
  const { t } = useI18n();
  const pairs = sameQuestionReflections(previous, current);
  const ragPair = ragEvidence ? pairs.findIndex(({ skill }) => skill === "rag") : -1;
  const agentPair = agentEvidence
    ? pairs.findIndex(
        ({ skill, lesson }) => skill === "evaluation" && lesson === "agent-evaluation",
      )
    : -1;
  return (
    <section
      className="notice interview-retake"
      id={interviewReflectionId}
      tabIndex={-1}
      aria-labelledby="interview-retake-heading"
    >
      <h3 id="interview-retake-heading">{t("Retake reflection")}</h3>
      {pairs.length === 0 ? (
        <p>
          {t(
            "Review both reports separately when the same prompt has no reviewed answer in both attempts.",
          )}
        </p>
      ) : (
        pairs.map(
          (
            { ref, prompt, first, second, firstAnswer, secondAnswer, lesson, lessonIndex },
            index,
          ) => (
            <details className="interview-retake-question" key={ref} open={index === 0}>
              <summary>{prompt}</summary>
              <p>{t("Use the same checklist for both answers")}</p>
              {lesson && (
                <p>
                  {t("Lesson for this practice")} ·{" "}
                  <span lang="en">{courseLessons[lesson].title}</span>
                </p>
              )}
              <ul>
                <li>{t("Describe a concrete baseline and what changed.")}</li>
                <li>
                  {lesson
                    ? t(lessonRetakeCriteria[lesson])
                    : t("Name the evidence that supports your conclusion.")}
                </li>
                <li>{t("Explain one tradeoff or failure and your next step.")}</li>
              </ul>
              <div className="interview-retake-answers">
                {[
                  { label: t("First answer"), review: first, answer: firstAnswer },
                  { label: t("Retake answer"), review: second, answer: secondAnswer },
                ].map(({ label, review, answer }) => (
                  <article className="interview-feedback" key={label}>
                    <h4>{label}</h4>
                    <blockquote>{review.quote}</blockquote>
                    {review.strength && (
                      <p>
                        <strong>{t("Observed strength")}</strong>
                        <br />
                        {review.strength}
                      </p>
                    )}
                    {review.improvement && (
                      <p>
                        <strong>{t("What to strengthen")}</strong>
                        <br />
                        {review.improvement}
                      </p>
                    )}
                    <details>
                      <summary>{t("Read full answer")}</summary>
                      <p className="interview-retake-transcript">{answer}</p>
                    </details>
                  </article>
                ))}
              </div>
              {agentEvidence && index === agentPair && (
                <InterviewAgentRetakeEvidence {...agentEvidence} reflection />
              )}
              {ragEvidence && index === ragPair && (
                <InterviewRagRetakeEvidence {...ragEvidence} reflection />
              )}
              {lesson && (
                <div className="interview-actions">
                  {previous.practice[String(lessonIndex)]?.evidenceUrl ? (
                    <Link
                      className="button secondary"
                      href={practicePortfolioHref(previous.id, lessonIndex, current.id)}
                    >
                      {t("Draft a portfolio reference from this practice")}
                    </Link>
                  ) : (
                    <Link
                      className="button secondary"
                      href={interviewPracticeHref(previous.id, lessonIndex)}
                      onNavigate={(event) => {
                        event.preventDefault();
                        window.location.assign(interviewPracticeHref(previous.id, lessonIndex));
                      }}
                    >
                      {t("Add a work sample to the original practice task")}
                    </Link>
                  )}
                </div>
              )}
            </details>
          ),
        )
      )}
    </section>
  );
}
