"use client";

import "./styles.css";
import Link from "next/link";
import { useEffect, useState } from "react";
import { sampleText } from "@/components/interview/sample-text";
import { useI18n, useLocaleChange, type Locale } from "@/lib/i18n";
import { SampleReview } from "./sample-review";
import { sampleHref } from "@/modules/interview/sample-href";
import { courseLessons, courseDiscussionHref } from "@/modules/learning/course-lessons";
import { ragPortfolioPathHref } from "@/modules/learning/rag-portfolio-path";
import { ReportInvitation } from "./warmup-link";

const lesson = courseLessons["advanced-rag-pipeline"];
const courseUrl = "https://www.deeplearning.ai" + lesson.path;
const discussion = courseDiscussionHref(courseUrl);

type Initial = { locale: Locale; labels: ReturnType<typeof sampleText> };
export function InterviewReportSample({ initial, origin }: { initial?: Initial; origin: string }) {
  const { locale, setLocale, t, fmt } = useI18n();
  const { loading, failed } = useLocaleChange();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (initial) setLocale(initial.locale, { remember: false });
    setReady(true);
  }, [initial, setLocale]);
  const entry =
    initial && (!ready || loading === initial.locale || failed === initial.locale)
      ? initial
      : undefined;
  const labels = entry?.labels ?? sampleText(t);

  return (
    <div className="interview-report-sample" lang={entry?.locale ?? locale}>
      <div className="page-heading">
        <div>
          <h1>{labels.title}</h1>
          <p className="page-description">{labels.summary}</p>
        </div>
        <Link className="button secondary" href="/interviews/">
          {labels.interview}
        </Link>
      </div>
      <section className="panel interview-conversation" aria-labelledby="sample-question">
        <h2 id="sample-question">{labels.question}</h2>
        <div className="interview-feedback">
          <h3>{labels.answerLabel}</h3>
          <blockquote>{labels.answer}</blockquote>
        </div>
        <div className="interview-retake-answers">
          <article className="interview-feedback">
            <h3>{labels.strengthLabel}</h3>
            <p>{labels.strength}</p>
          </article>
          <article className="interview-feedback">
            <h3>{labels.improveLabel}</h3>
            <p>{labels.improve}</p>
          </article>
        </div>
      </section>
      <SampleReview
        copy={labels.review}
        url={origin + sampleHref(entry?.locale ?? locale) + "#sample-review"}
      />
      <section className="panel interview-setup" aria-labelledby="sample-improvement">
        <h2 id="sample-improvement">{labels.taskLabel}</h2>
        <p>
          <a className="text-link" href={courseUrl} target="_blank" rel="noopener noreferrer">
            <span lang="en">Building and Evaluating Advanced RAG</span>
            <span className="sr-only"> · {labels.newTab}</span>
          </a>{" "}
          · <span lang="en">{lesson.title}</span> ·{" "}
          {labels.duration.replace("{minutes}", fmt.number(lesson.minutes))}
        </p>
        <p>{labels.task}</p>
        {discussion && (
          <p>
            <a className="text-link" href={discussion} target="_blank" rel="noopener noreferrer">
              {labels.review.talk}
              <span className="sr-only"> · {labels.newTab}</span>
            </a>
          </p>
        )}
        <div className="interview-actions">
          <Link className="button primary" href={ragPortfolioPathHref}>
            {labels.worksheet}
          </Link>
          <Link className="button secondary" href="/warmup/">
            {labels.warmup}
          </Link>
        </div>
        <ReportInvitation copy={labels.invitation} />
      </section>
    </div>
  );
}
