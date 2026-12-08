"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { msg, useI18n } from "@/lib/i18n";
import {
  ragOutcomes,
  serializeRagCheckpoint,
  summarizeRagBenchmark,
  type RagOutcome,
  type RagResult,
  type RagResults,
} from "@/modules/learning/rag-benchmark";
import { serializeWarmupDraft } from "@/modules/outcomes/portable-warmup";
import { workSamplePortfolioHref } from "@/modules/outcomes/work-sample-portfolio";

import { RagBenchmarkCheckpoint } from "./rag-benchmark-checkpoint";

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
  const { t, fmt, locale } = useI18n();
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

  function caseLines({ id: number, expected, baseline, reranked }: (typeof cases)[number]) {
    return [
      caseLabel(number),
      `${t("Expected outcome")} · ${outcomeLabel(expected)}`,
      `${t(versions.baseline)} · ${outcomeLabel(baseline)}`,
      `${t(versions.reranked)} · ${outcomeLabel(reranked)}`,
      "",
    ];
  }

  function download(filename: string, content: string, type: string) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }

  function downloadResults() {
    const text = [
      t("RAG benchmark worksheet"),
      pairedLabel,
      ...(paired ? [comparison] : []),
      "",
      ...cases.flatMap(caseLines),
    ];
    download("rolefoundry-rag-benchmark.txt", text.join("\n"), "text/plain;charset=utf-8");
  }

  function downloadPortfolioDraft() {
    if (!paired) return;
    const evidence = [
      pairedLabel,
      comparison,
      "",
      ...cases.filter(({ baseline, reranked }) => baseline && reranked).flatMap(caseLines),
    ]
      .join("\n")
      .trimEnd();
    const file = serializeWarmupDraft({
      format: "rolefoundry-interview-warmup",
      version: 1,
      locale,
      role: null,
      question: t("How did reranking affect the answers, and what would you test next?"),
      fields: {
        context: t("Self-recorded practice ratings for a RAG benchmark."),
        action: "",
        evidence,
        next: "",
      },
      checked: [],
    });
    download("rolefoundry-rag-portfolio-draft.json", file, "application/json;charset=utf-8");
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
          "Only questions scored in both versions count in the comparison. Download a checkpoint to resume later.",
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
      <div className="learning-actions">
        <button className="button secondary" type="button" onClick={downloadResults}>
          {t("Download benchmark results")}
        </button>
        <button
          className="button secondary"
          type="button"
          disabled={!paired}
          onClick={downloadPortfolioDraft}
        >
          {t("Download portfolio draft (JSON)")}
        </button>
        {paired > 0 && process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" && (
          <Link
            className="button secondary"
            href={workSamplePortfolioHref}
            target="_blank"
            rel="noopener noreferrer"
            prefetch={false}
          >
            {t("Prepare portfolio draft")}
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </Link>
        )}
      </div>
      <RagBenchmarkCheckpoint
        hasRatings={cases.some(({ baseline, reranked }) => baseline || reranked)}
        onApply={setResults}
        onDownload={() =>
          download(
            "rolefoundry-rag-checkpoint.json",
            serializeRagCheckpoint(results),
            "application/json;charset=utf-8",
          )
        }
      />
      {paired > 0 && process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" && (
        <p className="muted">
          {t("In the evidence form, review the JSON draft and add what you did before saving.")}
        </p>
      )}
    </details>
  );
}
