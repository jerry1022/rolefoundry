"use client";

import "./styles.css";
import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import { courseLessons } from "@/modules/learning/course-lessons";
import { ragPortfolioPathHref } from "@/modules/learning/rag-portfolio-path";
import { ReportInvitation } from "./warmup-link";

const lesson = courseLessons["advanced-rag-pipeline"];

export function InterviewReportSample() {
  const { t, fmt } = useI18n();

  return (
    <div className="interview-report-sample">
      <div className="page-heading">
        <div>
          <h1>{t("Sample interview feedback")}</h1>
          <p className="page-description">
            {t(
              "Read a fictional interview answer, the feedback it supports, and a practice task you could do next.",
            )}
          </p>
        </div>
        <Link className="button secondary" href="/interviews/">
          {t("Mock interview")}
        </Link>
      </div>
      <section className="panel interview-conversation" aria-labelledby="sample-question">
        <h2 id="sample-question">
          {t("How would you debug a RAG answer with the wrong citation?")}
        </h2>
        <div className="interview-feedback">
          <h3>{t("Fictional answer")}</h3>
          <blockquote>
            {t(
              "I would compare each citation with the chunks the model saw. If the supporting passage is missing, I would investigate retrieval. If it is already in the context, I would check how the answer used it.",
            )}
          </blockquote>
        </div>
        <div className="interview-retake-answers">
          <article className="interview-feedback">
            <h3>{t("Observed strength")}</h3>
            <p>
              {t(
                "Checking which chunks reached the model helps separate a retrieval failure from an answer-generation failure.",
              )}
            </p>
          </article>
          <article className="interview-feedback">
            <h3>{t("What to strengthen")}</h3>
            <p>
              {t(
                "The answer names two possible causes. Add a fixed set of questions, a baseline, and a way to decide if each citation supports the answer.",
              )}
            </p>
          </article>
        </div>
      </section>
      <section className="panel interview-setup" aria-labelledby="sample-improvement">
        <h2 id="sample-improvement">{t("Practice this improvement")}</h2>
        <p>
          <a
            className="text-link"
            href={`https://www.deeplearning.ai${lesson.path}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <span lang="en">Building and Evaluating Advanced RAG</span>
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </a>{" "}
          · <span lang="en">{lesson.title}</span> ·{" "}
          {t("{minutes} minutes", { minutes: fmt.number(lesson.minutes) })}
        </p>
        <p>
          {t(
            "Run the same six questions before and after reranking. Keep the retrieved passages and mark whether each citation supports the answer. Bring one failure back to your next answer.",
          )}
        </p>
        <div className="interview-actions">
          <Link className="button primary" href={ragPortfolioPathHref}>
            {t("Open the RAG benchmark worksheet")}
          </Link>
          <Link className="button secondary" href="/warmup/">
            {t("Start a guest warm-up")}
          </Link>
        </div>
        <ReportInvitation />
      </section>
    </div>
  );
}
