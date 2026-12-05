import { useI18n } from "@/lib/i18n";
import type { InterviewSession } from "@/modules/interview/model";
import { sameQuestionReflections } from "@/modules/interview/retake-reflection";

export function InterviewRetakeReflection({
  previous,
  current,
}: {
  previous: InterviewSession;
  current: InterviewSession;
}) {
  const { t } = useI18n();
  const pairs = sameQuestionReflections(previous, current);
  return (
    <section className="notice interview-retake" aria-labelledby="interview-retake-heading">
      <h3 id="interview-retake-heading">{t("Retake reflection")}</h3>
      {pairs.length === 0 ? (
        <p>
          {t(
            "Review both reports separately when the same prompt has no reviewed answer in both attempts.",
          )}
        </p>
      ) : (
        pairs.map(({ ref, prompt, first, second, firstAnswer, secondAnswer, lesson }, index) => (
          <details className="interview-retake-question" key={ref} open={index === 0}>
            <summary>{prompt}</summary>
            <p>{t("Use the same checklist for both answers")}</p>
            <ul>
              <li>{t("Describe a concrete baseline and what changed.")}</li>
              <li>
                {lesson === "reranking"
                  ? t("Compare relevance and latency on the same queries.")
                  : lesson === "agent-evaluation"
                    ? t(
                        "Compare pass rates on the same cases and explain which failure blocks release.",
                      )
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
          </details>
        ))
      )}
    </section>
  );
}
