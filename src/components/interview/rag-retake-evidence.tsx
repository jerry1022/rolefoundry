"use client";

import { useState } from "react";
import { useI18n } from "@/lib/i18n";
import { summarizeRagBenchmark, type RagResults } from "@/modules/learning/rag-benchmark";
import { RagCheckpointFile } from "../learning/rag-checkpoint-file";

export type RagRetakeEvidence = {
  results: RagResults | null;
  onRead: (results: RagResults | null) => void;
};

export function InterviewRagRetakeEvidence({
  results,
  onRead,
  reflection = false,
}: RagRetakeEvidence & { reflection?: boolean }) {
  const { t, fmt } = useI18n();
  const [initiallyOpen] = useState(() => reflection && Boolean(results));
  const summary = results && summarizeRagBenchmark(results);
  const failures = summary?.cases.filter(
    ({ baseline, reranked, expected }) => baseline && reranked && reranked !== expected,
  );

  return (
    <details className="learning-rag-checkpoint" open={initiallyOpen}>
      <summary>{t("Refer to your RAG benchmark results")}</summary>
      <p>
        {reflection
          ? t("Compare your recorded results with both answers. The file stays in this tab.")
          : t(
              "Open the worksheet checkpoint to see your recorded results while you answer. The file stays in this tab.",
            )}
      </p>
      <RagCheckpointFile onRead={(checkpoint) => onRead(checkpoint?.results ?? null)} />
      {summary && (
        <div role="status">
          <p>
            {t("{paired} of {count} questions scored in both versions", {
              paired: fmt.number(summary.paired),
              count: fmt.number(summary.cases.length),
            })}
          </p>
          {summary.paired > 0 ? (
            <>
              <p>
                {t(
                  "Baseline passed {baseline} of {paired}. Reranked passed {reranked} of {paired}. Regressions: {regressions}.",
                  {
                    baseline: fmt.number(summary.baselinePassed),
                    paired: fmt.number(summary.paired),
                    reranked: fmt.number(summary.rerankedPassed),
                    regressions: fmt.number(summary.regressions),
                  },
                )}
              </p>
              {failures?.length ? (
                <p>
                  {t("Reranked cases to investigate: {cases}.", {
                    cases: fmt.list(failures.map(({ id }) => fmt.number(id))),
                  })}
                </p>
              ) : null}
              <p>{t("Explain what changed, one limitation, and the next test you would run.")}</p>
            </>
          ) : (
            <p>{t("Rate at least one question in both versions to compare results.")}</p>
          )}
        </div>
      )}
    </details>
  );
}
