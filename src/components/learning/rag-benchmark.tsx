"use client";

import { useId, useState } from "react";
import { msg, useI18n } from "@/lib/i18n";
import {
  ragOutcomes,
  summarizeRagBenchmark,
  type RagOutcome,
  type RagResult,
  type RagResults,
} from "@/modules/learning/rag-benchmark";

const outcomes = {
  supported: msg("Supported answer"),
  unsupported: msg("Unsupported answer"),
  abstained: msg("Abstained"),
} satisfies Record<RagOutcome, string>;
const versions = {
  baseline: msg("Baseline"),
  reranked: msg("Reranked"),
};

export function RagBenchmark() {
  const id = useId();
  const { t, fmt } = useI18n();
  const [results, setResults] = useState<RagResults>({});
  const { cases, paired, baselinePassed, rerankedPassed, regressions } =
    summarizeRagBenchmark(results);
  const caseLabel = (number: number) => t("Question {number}", { number: fmt.number(number) });
  const outcomeLabel = (outcome?: RagOutcome) => (outcome ? t(outcomes[outcome]) : "—");
  const pairedLabel = t("{paired} of {count} questions scored in both versions", {
    paired: fmt.number(paired),
    count: fmt.number(cases.length),
  });
  const comparison = t(
    "Baseline passed {baseline} of {paired}. Reranked passed {reranked} of {paired}. Regressions: {regressions}.",
    {
      baseline: fmt.number(baselinePassed),
      paired: fmt.number(paired),
      reranked: fmt.number(rerankedPassed),
      regressions: fmt.number(regressions),
    },
  );

  function update(number: number, version: keyof RagResult, value: string) {
    const outcome = ragOutcomes.find((option) => option === value);
    setResults((previous) => ({
      ...previous,
      [number]: { ...previous[number], [version]: outcome },
    }));
  }

  function download() {
    const text = [
      t("RAG benchmark worksheet"),
      pairedLabel,
      ...(paired ? [comparison] : []),
      "",
      ...cases.flatMap(({ id: number, expected, baseline, reranked }) => [
        caseLabel(number),
        `${t("Expected outcome")} · ${outcomeLabel(expected)}`,
        `${t(versions.baseline)} · ${outcomeLabel(baseline)}`,
        `${t(versions.reranked)} · ${outcomeLabel(reranked)}`,
        "",
      ]),
    ];
    const url = URL.createObjectURL(
      new Blob([text.join("\n")], { type: "text/plain;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "rolefoundry-rag-benchmark.txt";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }

  return (
    <details className="learning-rag-benchmark">
      <summary>{t("RAG benchmark worksheet")}</summary>
      <p>
        {t(
          "Score the same six questions in both versions. The first five need a supported answer. The last should abstain because the documents do not answer it.",
        )}
      </p>
      <p className="muted">
        {t(
          "Only questions scored in both versions count in the comparison. Download the ratings before leaving this page.",
        )}
      </p>
      <ol>
        {cases.map(({ id: number, baseline, reranked }) => {
          const label = `${id}-question-${number}`;
          return (
            <li key={number} aria-labelledby={label}>
              <h5 id={label}>{caseLabel(number)}</h5>
              <div className="learning-rag-benchmark-inputs">
                {(["baseline", "reranked"] as const).map((version) => (
                  <label key={version}>
                    <span id={`${label}-${version}`}>{t(versions[version])}</span>
                    <select
                      className="text-input"
                      value={(version === "baseline" ? baseline : reranked) ?? ""}
                      aria-labelledby={`${label} ${label}-${version}`}
                      onChange={(event) => update(number, version, event.target.value)}
                    >
                      <option value="">{t("Choose outcome")}</option>
                      {ragOutcomes.map((outcome) => (
                        <option key={outcome} value={outcome}>
                          {outcomeLabel(outcome)}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </li>
          );
        })}
      </ol>
      <div role="status">
        <p>{pairedLabel}</p>
        {paired > 0 && <p>{comparison}</p>}
      </div>
      <button className="button secondary" type="button" onClick={download}>
        {t("Download benchmark results")}
      </button>
    </details>
  );
}
