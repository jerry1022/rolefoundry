"use client";
import "../career/styles.css";
import { useState } from "react";
import { useI18n, msg } from "@/lib/i18n";
import type { InterviewSession } from "@/modules/interview/model";
import { questions } from "@/modules/interview/questions";

export function InterviewGrowth({
  sessions,
  onOpen,
}: {
  sessions: InterviewSession[];
  onOpen: (s: InterviewSession) => void;
}) {
  const { t, fmt } = useI18n();
  const reports = [...sessions]
    .filter((s) => s.report)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const [before, setBefore] = useState("");
  const [after, setAfter] = useState("");
  const first = reports.find((s) => s.id === before) ?? reports.at(-2);
  const last = reports.find((s) => s.id === after) ?? reports.at(-1);
  if (!reports.length) return null;
  return (
    <section className="panel interview-growth">
      <p className="eyebrow">{t("YOUR PRACTICE JOURNEY")}</p>
      <h2>{t("Growth timeline")}</h2>
      <p>
        {t(
          "Compare the evidence in your answers over time. These observations do not measure ability or hiring probability.",
        )}
      </p>
      <ol className="growth-timeline">
        {reports.map((s) => (
          <li key={s.id}>
            <button className="button secondary" onClick={() => onOpen(s)}>
              {fmt.date(s.created_at)} · {s.level} · {s.locale}
            </button>
            <p>
              {t("{count} answers reviewed", { count: s.report!.feedback.reviews.length })} ·{" "}
              {t("{count} practice reviews", {
                count: Object.values(s.practice).reduce((n, p) => n + p.reviews, 0),
              })}
            </p>
          </li>
        ))}
      </ol>
      {first && last && (
        <>
          <div className="interview-fields">
            {[
              [msg("Earlier transcript"), first, setBefore],
              [msg("Later transcript"), last, setAfter],
            ].map(([label, value, set]) => {
              const selected = value as InterviewSession;
              return (
                <label key={label as string}>
                  {t(label as string)}
                  <select
                    value={selected.id}
                    onChange={(e) => (set as (id: string) => void)(e.target.value)}
                  >
                    {reports.map((s) => (
                      <option key={s.id} value={s.id}>
                        {fmt.date(s.created_at)} · {s.id.slice(0, 8)}
                      </option>
                    ))}
                  </select>
                </label>
              );
            })}
          </div>
          {(first.locale !== last.locale ||
            first.level !== last.level ||
            first.role_context !== last.role_context) && (
            <p className="notice">
              {t(
                "These sessions have different language, level or role context. Compare them with that difference in mind.",
              )}
            </p>
          )}
          {questions(last.locale).map((q) => (
            <details key={q.id}>
              <summary>{q.prompt}</summary>
              <div className="growth-comparison">
                {[first, last].map((s, i) => {
                  const review = s.report!.feedback.reviews.find((r) => r.answerRef === q.id);
                  return (
                    <article key={`${s.id}:${i}`}>
                      <h3>{t(i === 0 ? "Earlier transcript" : "Later transcript")}</h3>
                      <p>
                        {s.custom_questions[q.id]?.prompt ??
                          questions(s.locale).find((item) => item.id === q.id)?.prompt}
                      </p>
                      <blockquote className="interview-transcript">
                        {s.answers[q.id] || t("Not enough evidence")}
                      </blockquote>
                      {review?.strength && (
                        <p>
                          <strong>{t("Observed strength")}</strong>
                          <br />
                          {review.strength}
                        </p>
                      )}
                      {review?.improvement && (
                        <p>
                          <strong>{t("What to strengthen")}</strong>
                          <br />
                          {review.improvement}
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>
            </details>
          ))}
        </>
      )}
    </section>
  );
}
