"use client";

import { useId, useState } from "react";
import { downloadFile } from "@/lib/download-file";
import { msg, useI18n } from "@/lib/i18n";
import { lessonRetakeCriteria } from "@/lib/course-lesson-practice";
import type { StructuredOutputEvidence } from "./structured-output-practice";
import styles from "./rag-routing.module.css";

const routes = { lookup: msg("Look up a passage"), summary: msg("Summarize documents") };
type Route = keyof typeof routes;
const examples = [
  {
    request: msg("Which section specifies the refund deadline?"),
    target: "lookup",
    observed: "lookup",
  },
  {
    request: msg("What changed across the last three support policies?"),
    target: "summary",
    observed: "lookup",
  },
  {
    request: msg("How many days do international returns take?"),
    target: "lookup",
    observed: "lookup",
  },
  {
    request: msg("What do customers complain about most across the regional reports?"),
    target: "summary",
    observed: "summary",
  },
  {
    request: msg("Summarize the common causes of delays in all incident reports."),
    target: "summary",
    observed: "summary",
  },
  {
    request: msg("Which form is required to exchange a damaged item?"),
    target: "lookup",
    observed: "summary",
  },
] satisfies { request: string; target: Route; observed: Route }[];

const total = examples.length;
const routerMatches = examples.filter((row) => row.target === row.observed).length;
export default function RagRouting({ answer }: { answer: StructuredOutputEvidence }) {
  const { t } = useI18n();
  const id = useId();
  const [choices, setChoices] = useState<(Route | "")[]>(() => examples.map(() => ""));
  const [checked, setChecked] = useState(false);
  const [step, setStep] = useState("");
  const done = choices.filter(Boolean).length;
  const matches = examples.filter((row, index) => row.target === choices[index]).length;
  const complete = checked && step === "retrieval";
  const title = t("Diagnose six RAG requests");
  const yours = t("Your choices matched {count} of {total} expected routes.", {
    count: matches,
    total,
  });
  const simulated = t(
    "Simulated RAG exercise · The router matched {count} of {total} expected routes.",
    { count: routerMatches, total },
  );
  const mistakes = t(
    "Case 2 searched one policy and missed changes across versions. Case 6 summarized the handbook instead of locating the form.",
  );
  const diagnosis = t(
    "Case 3 retrieved domestic rules for an international return despite the correct route. Retest the same query and check whether the international policy appears in the top results.",
  );
  const observation = [simulated, mistakes, diagnosis].join("\n");
  const added = answer.evidence.includes(observation);
  const combined = [answer.evidence, observation].filter(Boolean).join("\n\n");
  const fits = combined.length <= answer.limit;
  const expected = (route: Route) =>
    t("Expected route · {route}", { route: t(routes[route]) });
  const observed = (route: Route) =>
    t("Simulated route · {route}", { route: t(routes[route]) });
  function download() {
    const rows = examples.map(({ request, target, observed: actual }, index) => {
      const pick = choices[index];
      return [
        `${index + 1}. ${t(request)}`,
        pick && t("Your route · {route}", { route: t(routes[pick]) }),
        expected(target),
        observed(actual),
      ].join("\n");
    });
    downloadFile(
      "rolefoundry-rag-routing.txt",
      [title, yours, observation, ...rows, t(lessonRetakeCriteria["rag-query-routing"])].join(
        "\n\n",
      ),
      "text/plain;charset=utf-8",
    );
  }
  return (
    <details className={styles.exercise}>
      <summary>{title}</summary>
      <p>
        {t(
          "Choose a route for each fictional request. Look up a passage for a specific fact or summarize several documents for a broader view. Then compare with a simulated router.",
        )}
      </p>
      <ol>
        {examples.map(({ request, target, observed: actual }, index) => (
          <li key={request}>
            <fieldset className={styles.choice}>
              <legend>{t(request)}</legend>
              <div>
                {(["lookup", "summary"] as const).map((route) => (
                  <label key={route}>
                    <input
                      type="radio"
                      name={`${id}-${index}`}
                      autoComplete="off"
                      value={route}
                      checked={choices[index] === route}
                      onChange={() => {
                        setChoices((prev) => prev.map((old, i) => (i === index ? route : old)));
                        setChecked(false);
                        setStep("");
                      }}
                    />
                    {t(routes[route])}
                  </label>
                ))}
              </div>
            </fieldset>
            {checked && (
              <div className={styles.trace}>
                <span>
                  {choices[index] !== target && <strong>{t("Mismatch")} · </strong>}
                  {expected(target)}
                </span>
                <span>
                  {target !== actual && <strong>{t("Mismatch")} · </strong>}
                  {observed(actual)}
                </span>
              </div>
            )}
          </li>
        ))}
      </ol>
      <button
        type="button"
        className="button secondary"
        disabled={done !== total || checked}
        onClick={() => setChecked(true)}
      >
        {t("Compare routing decisions")}
      </button>
      <div role="status">
        {checked ? (
          <>
            <p>{yours}</p>
            <p>{simulated}</p>
            <p>{mistakes}</p>
          </>
        ) : (
          <p>{t("{done} of {total} requests labeled", { done, total })}</p>
        )}
      </div>
      {checked && (
        <>
          <label>
            {t(
              "Case 3 used the correct route but returned only the domestic returns policy. Which step would you investigate first?",
            )}
            <select
              className="text-input"
              autoComplete="off"
              value={step}
              onChange={(e) => setStep(e.currentTarget.value)}
            >
              <option value="">{t("Choose a step")}</option>
              <option value="routing">{t("Route selection")}</option>
              <option value="retrieval">{t("Passage retrieval")}</option>
              <option value="generation">{t("Answer generation")}</option>
            </select>
          </label>
          <div role="status">
            {step && (
              <p>
                {complete
                  ? diagnosis
                  : t(
                      "Check the retrieved passages before changing the router or rewriting the final answer.",
                    )}
              </p>
            )}
            {complete && added && <p>{t("Simulated results added to your evidence.")}</p>}
            {complete && !added && !fits && (
              <p>{t("Shorten your evidence before appending the simulated results.")}</p>
            )}
          </div>
          {complete && (
            <>
              <p>{t(lessonRetakeCriteria["rag-query-routing"])}</p>
              <div className={styles.actions}>
                <button className="button secondary" type="button" onClick={download}>
                  {t("Download comparison results (TXT)")}
                </button>
                <button
                  className="button secondary"
                  type="button"
                  disabled={added || !fits}
                  onClick={() => {
                    if (!added && fits) answer.onAppend(combined);
                  }}
                >
                  {t("Add simulated results to this answer")}
                </button>
              </div>
            </>
          )}
        </>
      )}
    </details>
  );
}
