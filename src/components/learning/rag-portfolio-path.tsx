"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { msg, useI18n } from "@/lib/i18n";
import { courseLessons } from "@/modules/learning/course-lessons";
import { courseWorkSampleHref, publicCoursePracticeHref } from "@/modules/learning/course-links";
import { courseWorkSample } from "@/modules/learning/course-work-samples";
import type { CourseCatalog } from "@/modules/learning/ports";
import {
  loadRagPortfolioStages,
  ragPortfolioPathHref,
  ragPortfolioPathId,
  ragPortfolioStages,
} from "@/modules/learning/rag-portfolio-path";

import { RagBenchmark } from "./rag-benchmark";
import { RagStarterDataset } from "./rag-starter-dataset";

const sessionMinutes = 30;
const exercises = {
  "advanced-rag-pipeline": {
    title: msg("Build a baseline with citations"),
    task: msg(
      "Use a small set of public documents. Write six questions, including one the documents cannot answer. Save each expected source and run your baseline on all six.",
    ),
  },
  reranking: {
    title: msg("Measure what reranking changes"),
    task: msg(
      "Keep the documents and six questions fixed. Compare the baseline and reranked results for source relevance and response time. Save the case that benefited least and note any regressions.",
    ),
  },
  "model-graded-evals": {
    title: msg("Turn a failure into a regression check"),
    task: msg(
      "Manually label whether each answer is supported by its cited source. Compare those labels with an automated check. Keep a disagreement, or the hardest case if they agree, as a regression test.",
    ),
  },
};

export function RagPortfolioPath({
  catalog,
  standalone = false,
  practiceReturn,
}: {
  catalog?: Pick<CourseCatalog, "list">;
  standalone?: boolean;
  practiceReturn?: { href: string; hash: string };
}) {
  const { t } = useI18n();
  const details = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(standalone);
  const [stages, setStages] = useState<Awaited<ReturnType<typeof loadRagPortfolioStages>> | null>(
    null,
  );
  const checkingLessons = Boolean(catalog && open && !stages);

  useEffect(() => {
    if (standalone) return;
    function followHash() {
      if (window.location.hash !== `#${ragPortfolioPathId}` || !details.current) return;
      details.current.open = true;
      setOpen(true);
      details.current
        .querySelector<HTMLElement>(":scope > summary")
        ?.focus({ preventScroll: true });
      details.current.scrollIntoView({ block: "start" });
    }
    followHash();
    window.addEventListener("hashchange", followHash);
    return () => window.removeEventListener("hashchange", followHash);
  }, [standalone]);
  useEffect(() => {
    if (!catalog || !checkingLessons) return;
    const controller = new AbortController();
    const deadline = AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)]);
    void loadRagPortfolioStages(catalog, deadline).then((result) => {
      if (!controller.signal.aborted) setStages(result);
    });
    return () => controller.abort();
  }, [catalog, checkingLessons]);

  const starter = stages?.find(({ lessonId }) => lessonId === "advanced-rag-pipeline")?.course;
  const templateHref =
    starter && courseWorkSample(starter) === "advanced-rag-pipeline"
      ? courseWorkSampleHref(publicCoursePracticeHref(starter)) + (practiceReturn?.hash ?? "")
      : undefined;
  const StepTitle = standalone ? "h3" : "h4";
  const content = (
    <>
      <p>
        {t(
          "Start with a document Q&A prototype and keep the same six questions across three sessions. Aim for 30 minutes per session if you already have a Python environment. A full build may take longer.",
        )}
      </p>
      <RagStarterDataset />
      <ol className="learning-portfolio-steps" aria-busy={checkingLessons}>
        {ragPortfolioStages.map(({ lessonId, search }) => {
          const lesson = courseLessons[lessonId];
          const course = stages?.find((stage) => stage.lessonId === lessonId)?.course;
          const courseLink =
            course ??
            (!catalog
              ? { title: search, url: new URL(lesson.path, "https://www.deeplearning.ai").href }
              : undefined);
          const exercise = exercises[lessonId];
          return (
            <li key={lessonId}>
              <StepTitle>{t(exercise.title)}</StepTitle>
              {courseLink && (
                <p>
                  <a
                    className="text-link"
                    href={courseLink.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span lang="en">{courseLink.title}</span>
                    <span className="sr-only"> · {t("Opens in a new tab")}</span>
                  </a>
                  {" · "}
                  <span lang="en">{lesson.title}</span>
                  {" · "}
                  {t("{minutes} minutes", { minutes: lesson.minutes })}
                </p>
              )}
              {stages && !course && (
                <p className="muted">
                  {t("The reviewed lesson is unavailable. You can still do this exercise.")}
                </p>
              )}
              <p>
                {t("Hands-on practice · {minutes} min", {
                  minutes: sessionMinutes - lesson.minutes,
                })}
                {" · "}
                {t(exercise.task)}
              </p>
            </li>
          );
        })}
      </ol>
      {checkingLessons && <p role="status">{t("Checking reviewed lessons…")}</p>}
      {stages?.some((stage) => stage.failed) && (
        <button className="button secondary" type="button" onClick={() => setStages(null)}>
          {t("Retry course suggestions")}
        </button>
      )}
      <RagBenchmark />
      <StepTitle>{t("What to show in the interview")}</StepTitle>
      <p>
        {t(
          "Keep a README, the before-and-after results, and one failure you can explain. Be ready to describe what changed, how you measured it, and when you would skip reranking.",
        )}
      </p>
      {(templateHref || practiceReturn) && (
        <div className="learning-actions">
          {templateHref && (
            <Link className="button secondary" href={templateHref} prefetch={false}>
              {t("Open the RAG work sample template")}
            </Link>
          )}
          {practiceReturn && (
            <Link className="button primary" href={practiceReturn.href} prefetch={false}>
              {t("Back to interview practice task")}
            </Link>
          )}
        </div>
      )}
    </>
  );
  if (standalone)
    return (
      <section
        className="panel learning-career-track learning-portfolio-path"
        id={ragPortfolioPathId}
        aria-labelledby={`${ragPortfolioPathId}-heading`}
      >
        <h2 id={`${ragPortfolioPathId}-heading`}>{t("RAG project steps")}</h2>
        {content}
      </section>
    );
  return (
    <details
      ref={details}
      className="panel learning-career-track learning-portfolio-path"
      id={ragPortfolioPathId}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>{t("Build a RAG portfolio project")}</summary>
      <p>
        <Link className="text-link" href={ragPortfolioPathHref} prefetch={false}>
          {t("Open the RAG project guide")}
        </Link>
      </p>
      {content}
    </details>
  );
}
