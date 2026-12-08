"use client";

import Link from "next/link";
import { useState } from "react";
import { downloadFile } from "@/lib/download-file";
import { msg, useI18n } from "@/lib/i18n";
import { PracticeRoleRequirement } from "./practice-role-requirement";
import { PageHeading } from "../ui/page-heading";

const actions = {
  continue: msg("Keep the current rollout"),
  hold: msg("Hold the rollout and investigate"),
  rollback: msg("Roll back to the baseline"),
} as const;

const windows = [
  {
    id: "normal",
    observation: msg(
      "200 labeled packages. Baseline 94% correct, candidate 93%. The input mix is stable.",
    ),
    expected: "continue",
    explanation: msg("The sample is large enough and the drop is below the rollback threshold."),
  },
  {
    id: "shift",
    observation: msg(
      "20 labeled packages. Baseline 95% correct, candidate 90%. Overnight volume doubled.",
    ),
    expected: "hold",
    explanation: msg(
      "Investigate the input change and gather labels. The sample cannot support a performance decision.",
    ),
  },
  {
    id: "slice",
    observation: msg(
      "140 labeled overnight packages. Baseline 92% correct, candidate 84%. Overall accuracy looks stable.",
    ),
    expected: "rollback",
    explanation: msg(
      "The overnight group exceeds the rollback threshold even though the overall average looks stable.",
    ),
  },
] as const;

const rolloutRule = msg(
  "Use this exercise’s rollout rule. With at least 100 labeled examples, roll back if accuracy drops by 5 percentage points or more for any tracked group. Hold and investigate when the input mix shifts and too few labels are available. Otherwise keep the current rollout.",
);

type Choice = keyof typeof actions;
type WindowId = (typeof windows)[number]["id"];

export function MlMonitoringPractice() {
  const { t, fmt } = useI18n();
  const [choices, setChoices] = useState<Partial<Record<WindowId, Choice>>>({});
  const [reviewed, setReviewed] = useState(false);
  const complete = windows.every(({ id }) => choices[id]);
  const correct = windows.filter(({ id, expected }) => choices[id] === expected).length;

  function download() {
    const title = t("ML monitoring worksheet");
    const content = windows.map(({ id, observation, expected, explanation }, index) =>
      [
        t("Monitoring window {number}", { number: fmt.number(index + 1) }),
        t(observation),
        t("Your decision: {decision}", { decision: choices[id] ? t(actions[choices[id]]) : "" }),
        t("Rubric: {decision}", { decision: t(actions[expected]) }),
        t(explanation),
      ].join("\n"),
    );
    downloadFile(
      "rolefoundry-ml-monitoring.txt",
      [
        title,
        t("Fictional model rollout and sample observations."),
        t(rolloutRule),
        ...content,
      ].join("\n\n"),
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
      <PracticeRoleRequirement topic="production-ml-monitoring" />
    </div>
  );
}
