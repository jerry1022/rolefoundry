"use client";

import Link from "next/link";
import { useState } from "react";
import { downloadFile } from "@/lib/download-file";
import { msg, useI18n } from "@/lib/i18n";
import {
  caveat,
  choices,
  groups,
  listeningCases,
  listeningResults,
  models,
  rankingEvidence,
  rankingExplanation,
  rankingPython,
  recommendationSearch,
  rule,
  type Cutoff,
  type Decision,
} from "@/lib/recommendation-work";
import { PageHeading } from "../ui/page-heading";
import { PracticeRelatedRoles } from "./practice-related-roles";
import { PracticeRoleRequirement } from "./practice-role-requirement";
import styles from "./recommendation-practice.module.css";

export function RecommendationPractice() {
  const { t, fmt } = useI18n();
  const [k, setK] = useState<Cutoff>(3);
  const [decision, setDecision] = useState<Decision>();
  const [reviewed, setReviewed] = useState(false);
  const answer = reviewed && decision ? { k, decision } : undefined;
  const warmupParams = answer && recommendationSearch(answer.k, answer.decision);
  return (
    <div className="learning-workspace">
      <PageHeading
        eyebrow={t("Learning path")}
        title={t("Compare two recommenders")}
        description={t(
          "A music app wants to change its recommendations. Check eight fictional listeners before approving a rollout.",
        )}
        action={
          <Link className="button secondary" href="/courses/">
            {t("Course resources")}
          </Link>
        }
      />
      <section className={`panel ${styles.lab}`} aria-labelledby="rank-title">
        <h2 id="rank-title">{t("Did we recommend the next track?")}</h2>
        <p>
          {t(
            "Each listener has one next play, hidden from both models. A hit means that track appears in the first K suggestions. Hit rate is hits divided by listeners.",
          )}
        </p>
        <fieldset className={styles.switcher}>
          <legend>{t("Suggestions shown per listener")}</legend>
          {([1, 3] as const).map((value) => (
            <label key={value}>
              <input
                type="radio"
                name="slots"
                checked={value === k}
                onChange={() => {
                  setK(value);
                  setDecision(undefined);
                  setReviewed(false);
                }}
              />
              {value === 1 ? t("First track only") : t("First three tracks")}
            </label>
          ))}
        </fieldset>
        <div className={styles.metrics} aria-live="polite" aria-atomic="true">
          {(Object.keys(groups) as (keyof typeof groups)[]).map((group) => {
            const results = listeningResults(k, group);
            return (
              <div className={styles.metric} key={group}>
                <h3>{t(groups[group])}</h3>
                {(["baseline", "candidate"] as const).map((model) => {
                  const hits = results[model];
                  return (
                    <div className={styles.row} key={model}>
                      <span>{t(models[model])}</span>
                      <strong>
                        {hits}/{results.total} ·{" "}
                        {fmt.number(Math.round((1000 * hits) / results.total) / 10)}%
                      </strong>
                      <div className={styles.bar} aria-hidden="true">
                        {Array.from({ length: results.total }, (_, i) => (
                          <span key={i} data-value={i < hits ? model : undefined} />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
        <details className={styles.raw}>
          <summary>{t("Check the eight ranks")}</summary>
          <p>
            {t(
              "The numbers show the rank of the next track. A dash means it was outside the first three. N marks new listeners and R marks returning listeners.",
            )}
          </p>
          <table>
            <thead>
              <tr>
                <th scope="col">{t("Listener")}</th>
                <th scope="col">{t(models.baseline)}</th>
                <th scope="col">{t(models.candidate)}</th>
              </tr>
            </thead>
            <tbody>
              {listeningCases.map((row) => (
                <tr key={row.id}>
                  <th scope="row">{row.id}</th>
                  {(["baseline", "candidate"] as const).map((model) => (
                    <td key={model}>{row[model] || "—"}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <button
            type="button"
            className="button secondary"
            onClick={() =>
              downloadFile("recommendation-review.py", rankingPython, "text/plain;charset=utf-8")
            }
          >
            {t("Reproduce the hit counts in Python")}
          </button>
        </details>
        <p>{t(rule)}</p>
        <fieldset className={styles.actions}>
          <legend>{t("Which decision follows the rule?")}</legend>
          {(Object.keys(choices) as Decision[]).map((key) => (
            <label key={key}>
              <input
                type="radio"
                name="decision"
                checked={key === decision}
                onChange={() => {
                  setDecision(key);
                  setReviewed(false);
                }}
              />
              {t(choices[key])}
            </label>
          ))}
        </fieldset>
        <button
          type="button"
          className="button primary"
          disabled={!decision}
          onClick={() => setReviewed(true)}
        >
          {t("Check my rollout decision")}
        </button>
        <div role="status">
          {answer && (
            <div className={styles.feedback}>
              <h3>
                {answer.decision === "hold"
                  ? t("Your decision follows the rule.")
                  : t("Check the new listener group again.")}
              </h3>
              <p>{t(rankingExplanation(k))}</p>
              <p>{t(caveat)}</p>
              <p>
                {t(
                  "Interview follow-up: What would you recommend to a first-time listener with no history, and how would you measure the result?",
                )}
              </p>
            </div>
          )}
        </div>
        {answer && (
          <div className="button-row">
            <button
              type="button"
              className="button secondary"
              onClick={() =>
                downloadFile(
                  "recommendation-review.txt",
                  rankingEvidence(answer, t),
                  "text/plain;charset=utf-8",
                )
              }
            >
              {t("Download my recommendation review")}
            </button>
            <Link href={`/warmup/?${warmupParams}`} prefetch={false} className="button secondary">
              {t("Explain my recommendation decision")}
            </Link>
          </div>
        )}
        <p>
          <a
            className="text-link"
            href="https://www.deeplearning.ai/specializations/machine-learning"
            target="_blank"
            rel="noopener noreferrer"
          >
            <span lang="en">Machine Learning Specialization</span> · DeepLearning.AI
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </a>
        </p>
      </section>
      <PracticeRoleRequirement topic="recommendation-systems" warmupParams={warmupParams} />
      <PracticeRelatedRoles
        skill="evaluation"
        warmupParams={warmupParams}
        topicalSearch={{
          topic: "recommendation-systems",
          requirementTopic: "recommendation-systems",
          label: msg("Find recent roles mentioning recommendation systems"),
        }}
      />
    </div>
  );
}
