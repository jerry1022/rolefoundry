"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { downloadFile } from "@/lib/download-file";
import { msg, useI18n } from "@/lib/i18n";
import {
  llmRegressionCases as cases,
  llmRegressionDecisions as decisions,
  llmRegressionEvidence,
  llmRegressionExplanation,
  llmRegressionPrompt,
  llmRegressionRule,
  llmRegressionScript,
  llmRegressionStatus,
  llmRegressionSummary,
  llmRegressionWarmupSearch,
  type LlmRegressionDecision,
} from "@/lib/llm-regression-work";
import { warmupPracticeReturnHref } from "@/modules/interview/practice-portfolio";
import { courseLessons } from "@/modules/learning/course-lessons";
import { PageHeading } from "../ui/page-heading";
import { LlmRegressionLocalResults } from "./llm-regression-local-results";
import { PracticeRelatedRoles } from "./practice-related-roles";
import { PracticeRoleRequirement } from "./practice-role-requirement";

const lesson = courseLessons["model-graded-evals"];

export function LlmRegressionPractice() {
  const { t, fmt } = useI18n();
  const [decision, setDecision] = useState<LlmRegressionDecision>();
  const [reviewed, setReviewed] = useState(false);
  const [returnHash, setReturnHash] = useState("");
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_IDENTITY_ENABLED !== "true") return;
    const read = () => setReturnHash(window.location.hash);
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const returnToPractice = warmupPracticeReturnHref(returnHash);
  const warmupParams = decision && reviewed ? llmRegressionWarmupSearch(decision) : undefined;
  const localWarmupParams = llmRegressionWarmupSearch("local");
  const roleWarmupParams = warmupParams ?? localWarmupParams;

  function download() {
    if (!decision || !reviewed) return;
    downloadFile(
      "rolefoundry-llm-regression-review.txt",
      llmRegressionEvidence(decision, t, fmt.number),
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
        <p>{llmRegressionSummary(t, fmt.number)}</p>
        <p>{t(llmRegressionRule)}</p>
        <ul className="detail-list">
          {cases.map((item) => (
            <li key={item.id}>
              <strong>{t(item.name)}</strong>
              <p>
                {t("Baseline {baseline} · Candidate {candidate}", {
                  baseline: llmRegressionStatus(item.baseline, t),
                  candidate: llmRegressionStatus(item.candidate, t),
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
          {warmupParams && (
            <Link
              className="button secondary"
              href={`/warmup/?${warmupParams}${returnToPractice ? returnHash : ""}`}
              prefetch={false}
            >
              {t("Rehearse your release decision")}
            </Link>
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
            <Link
              className="button secondary"
              href={`/warmup/?${localWarmupParams}${returnToPractice ? returnHash : ""}`}
              prefetch={false}
            >
              {t("Rehearse with a local result file")}
            </Link>
          </div>
          <LlmRegressionLocalResults />
        </details>
        <div role="status">
          {reviewed && (
            <>
              <p>{t(llmRegressionExplanation)}</p>
              <p>{t(llmRegressionPrompt)}</p>
            </>
          )}
        </div>
      </section>
      <PracticeRoleRequirement topic="llm-regression-testing" warmupParams={roleWarmupParams} />
      <PracticeRelatedRoles
        skill="evaluation"
        warmupParams={roleWarmupParams}
        warmupHint={msg("You can open your local regression result when you practice a requirement.")}
        topicalSearch={{
          topic: "llm-evaluation",
          requirementTopic: "llm-regression-testing",
          label: msg("Find recent roles mentioning LLM evaluation"),
        }}
      />
    </div>
  );
}
