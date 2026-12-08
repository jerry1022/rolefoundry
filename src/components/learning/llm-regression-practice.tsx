"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { downloadFile } from "@/lib/download-file";
import { msg, useI18n } from "@/lib/i18n";
import { llmRegressionCases as cases, llmRegressionScript } from "@/lib/llm-regression-work";
import { warmupPracticeReturnHref } from "@/modules/interview/practice-portfolio";
import { courseLessons } from "@/modules/learning/course-lessons";
import { PageHeading } from "../ui/page-heading";
import { PracticeRelatedRoles } from "./practice-related-roles";
import { PracticeRoleRequirement } from "./practice-role-requirement";

const decisions = {
  release: msg("Release the candidate"),
  hold: msg("Hold the release"),
} as const;
const baseline = cases.filter((item) => item.baseline).length;
const candidate = cases.filter((item) => item.candidate).length;
const decisionRule = msg(
  "Release only if the candidate does not break a check that the baseline passed.",
);
const explanation = msg(
  "Hold the release. The candidate passes more checks overall, but it stopped escalating billing disputes.",
);
const lesson = courseLessons["model-graded-evals"];

export function LlmRegressionPractice() {
  const { t, fmt } = useI18n();
  const [decision, setDecision] = useState<keyof typeof decisions>();
  const [reviewed, setReviewed] = useState(false);
  const [returnToPractice, setReturnToPractice] = useState<string>();
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_IDENTITY_ENABLED !== "true") return;
    const read = () => setReturnToPractice(warmupPracticeReturnHref(window.location.hash));
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const result = (passed: boolean) => t(passed ? msg("Pass") : msg("Fail"));
  const summary = t(
    "Baseline: {baseline} of {total} pass. Candidate: {candidate} of {total} pass.",
    {
      baseline: fmt.number(baseline),
      candidate: fmt.number(candidate),
      total: fmt.number(cases.length),
    },
  );

  function download() {
    if (!decision || !reviewed) return;
    const note = [
      t("Fictional LLM regression review"),
      summary,
      t(decisionRule),
      ...cases.map((item) =>
        t("{check} — Baseline {baseline}; candidate {candidate}.", {
          check: t(item.name),
          baseline: result(item.baseline),
          candidate: result(item.candidate),
        }),
      ),
      t("Your decision: {decision}", { decision: t(decisions[decision]) }),
      t(explanation),
      t("Which fixed test would you put in CI before trying another prompt change?"),
    ];
    downloadFile(
      "rolefoundry-llm-regression-review.txt",
      note.join("\n"),
      "text/plain;charset=utf-8",
    );
  }

  return (
    <div className="learning-workspace">
      <PageHeading
        eyebrow={t("Learning path")}
        title={t("Practice LLM regression testing")}
        description={t(
          "Compare two versions of a fictional support assistant and decide whether to release the candidate.",
        )}
        action={
          <Link className="button secondary" href="/courses/">
            {t("Course resources")}
          </Link>
        }
      />
      <section className="panel learning-agent-practice" aria-label={t("LLM regression worksheet")}>
        <p>
          <a
            href={`https://www.deeplearning.ai${lesson.path}/`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <span lang="en">Automated Testing for LLMOps</span>
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </a>{" "}
          · <span lang="en">{lesson.title}</span>
        </p>
        <p>{summary}</p>
        <p>{t(decisionRule)}</p>
        <ul className="detail-list">
          {cases.map((item) => (
            <li key={item.id}>
              <strong>{t(item.name)}</strong>
              <p>
                {t("Baseline {baseline} · Candidate {candidate}", {
                  baseline: result(item.baseline),
                  candidate: result(item.candidate),
                })}
              </p>
            </li>
          ))}
        </ul>
        <fieldset>
          <legend>{t("Choose a release decision")}</legend>
          {(Object.keys(decisions) as (keyof typeof decisions)[]).map((key) => (
            <label key={key}>
              <input
                type="radio"
                name="llm-regression-release"
                checked={decision === key}
                onChange={() => {
                  setDecision(key);
                  setReviewed(false);
                }}
              />{" "}
              {t(decisions[key])}
            </label>
          ))}
        </fieldset>
        <div className="learning-actions">
          <button
            className="button primary"
            type="button"
            disabled={!decision}
            onClick={() => setReviewed(true)}
          >
            {t("Check release decision")}
          </button>
          {reviewed && (
            <button className="button secondary" type="button" onClick={download}>
              {t("Download regression review")}
            </button>
          )}
          {reviewed && returnToPractice && (
            <Link className="button secondary" href={returnToPractice} prefetch={false}>
              {t("Back to interview practice task")}
            </Link>
          )}
        </div>
        <details>
          <summary>{t("Run the release checks in Node.js")}</summary>
          <p>
            {t(
              "The default example fails the release check. Edit the sample candidate responses to test a fix locally.",
            )}
          </p>
          <code>node rolefoundry-llm-regression.mjs</code>
          <div className="learning-actions">
            <button
              className="button secondary"
              type="button"
              onClick={() =>
                downloadFile(
                  "rolefoundry-llm-regression.mjs",
                  llmRegressionScript(),
                  "text/javascript;charset=utf-8",
                )
              }
            >
              {t("Download runnable regression checks")}
            </button>
          </div>
        </details>
        <div role="status">
          {reviewed && (
            <>
              <p>{t(explanation)}</p>
              <p>
                {t("Which fixed test would you put in CI before trying another prompt change?")}
              </p>
            </>
          )}
        </div>
      </section>
      <PracticeRoleRequirement topic="llm-regression-testing" />
      <PracticeRelatedRoles skill="evaluation" />
    </div>
  );
}
