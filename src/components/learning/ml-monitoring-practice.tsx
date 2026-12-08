"use client";

import Link from "next/link";
import { useState } from "react";
import { downloadFile } from "@/lib/download-file";
import { msg, useI18n } from "@/lib/i18n";
import {
  monitoringEvidence,
  monitoringWarmupSearch,
  rolloutActions as actions,
  rolloutRule,
  rolloutWindows as windows,
  type RolloutChoice as Choice,
  type RolloutChoices,
} from "@/lib/ml-monitoring-work";
import { PracticeRoleRequirement } from "./practice-role-requirement";
import { PracticeRelatedRoles } from "./practice-related-roles";
import { PageHeading } from "../ui/page-heading";

export function MlMonitoringPractice() {
  const { t, fmt } = useI18n();
  const [choices, setChoices] = useState<RolloutChoices>({});
  const [reviewed, setReviewed] = useState(false);
  const warmupParams = reviewed ? monitoringWarmupSearch(choices) : undefined;
  const complete = windows.every(({ id }) => choices[id]);
  const correct = windows.filter(({ id, expected }) => choices[id] === expected).length;

  function download() {
    downloadFile(
      "rolefoundry-ml-monitoring.txt",
      [t("ML monitoring worksheet"), monitoringEvidence(choices, t, fmt.number)].join("\n\n"),
      "text/plain;charset=utf-8",
    );
  }

  return (
    <div className="learning-workspace">
      <PageHeading
        eyebrow={t("Learning path")}
        title={t("Practice monitoring a model rollout")}
        description={t(
          "Decide when to keep, hold, or roll back a package-routing model in three fictional monitoring windows.",
        )}
        action={
          <Link className="button secondary" href="/courses/">
            {t("Course resources")}
          </Link>
        }
      />
      <section className="panel learning-agent-practice" aria-label={t("ML monitoring worksheet")}>
        <p>
          <a
            className="text-link"
            href="https://www.deeplearning.ai/courses/machine-learning-in-production"
            target="_blank"
            rel="noopener noreferrer"
          >
            <span lang="en">Machine Learning in Production</span>
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </a>
        </p>
        <p>{t(rolloutRule)}</p>
        <ol>
          {windows.map(({ id, observation, expected, explanation }, index) => (
            <li key={id}>
              <h2>{t("Monitoring window {number}", { number: fmt.number(index + 1) })}</h2>
              <p>{t(observation)}</p>
              <label>
                {t("Decision for window {number}", { number: fmt.number(index + 1) })}
                <select
                  className="text-input"
                  value={choices[id] ?? ""}
                  onChange={(event) => {
                    const value = event.currentTarget.value;
                    const selected = Object.keys(actions).find(
                      (key): key is Choice => key === value,
                    );
                    setChoices((previous) => ({ ...previous, [id]: selected }));
                    setReviewed(false);
                  }}
                >
                  <option value="">{t("Choose outcome")}</option>
                  {Object.entries(actions).map(([value, label]) => (
                    <option key={value} value={value}>
                      {t(label)}
                    </option>
                  ))}
                </select>
              </label>
              {reviewed && (
                <p>
                  <strong>{t(actions[expected])}</strong> · {t(explanation)}
                </p>
              )}
            </li>
          ))}
        </ol>
        <div className="learning-actions">
          <button
            type="button"
            className="button primary"
            disabled={!complete}
            onClick={() => setReviewed(true)}
          >
            {t("Check rollout decisions")}
          </button>
          <button
            type="button"
            className="button secondary"
            disabled={!reviewed}
            onClick={download}
          >
            {t("Download monitoring review")}
          </button>
          {warmupParams && (
            <Link className="button secondary" prefetch={false} href={`/warmup/?${warmupParams}`}>
              {t("Practice explaining your rollout decisions")}
            </Link>
          )}
        </div>
        <p role="status">
          {reviewed &&
            t("{correct} of {total} rollout decisions match the rubric.", {
              correct: fmt.number(correct),
              total: fmt.number(windows.length),
            })}
        </p>
        <p>
          {t(
            "In an interview, name the baseline, the group that triggered the decision, and the evidence you would collect next.",
          )}
        </p>
      </section>
      <PracticeRoleRequirement topic="production-ml-monitoring" warmupParams={warmupParams} />
      <PracticeRelatedRoles
        skill="evaluation"
        warmupParams={warmupParams}
        topicalSearch={{
          topic: "model-monitoring",
          requirementTopic: "production-ml-monitoring",
          label: msg("Find recent roles mentioning model monitoring"),
        }}
      />
    </div>
  );
}
