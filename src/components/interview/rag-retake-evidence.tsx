"use client";

import { useId, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import {
  summarizeRagBenchmark,
  type RagWorksheetCheckpoint,
} from "@/modules/learning/rag-benchmark";
import { RagCheckpointFile } from "../learning/rag-checkpoint-file";

export type RagRetakeEvidence = {
  checkpoint: RagWorksheetCheckpoint | null;
  onRead: (checkpoint: RagWorksheetCheckpoint | null) => void;
};

export function InterviewRagRetakeEvidence({
  checkpoint,
  onRead,
  reflection = false,
}: RagRetakeEvidence & { reflection?: boolean }) {
  const { t, fmt } = useI18n();
  const details = useRef<HTMLDetailsElement>(null);
  const notesId = useId();
  const [initiallyOpen] = useState(() => reflection && Boolean(checkpoint));
  const summary = checkpoint && summarizeRagBenchmark(checkpoint.results);
  const setup = checkpoint?.notes?.setup.trim();
  const next = checkpoint?.notes?.next.trim();
  const failures = summary?.cases.filter(
    ({ baseline, reranked, expected }) => baseline && reranked && reranked !== expected,
  );

  return (
    <details className="learning-rag-checkpoint" open={initiallyOpen} ref={details}>
      <summary>{t("Refer to your RAG benchmark results")}</summary>
      <p>
        {reflection
          ? t(
              "Compare your recorded results and notes with both answers. The file stays in this tab.",
            )
          : t(
              "Open the worksheet checkpoint to refer to your results and notes while you answer. The file stays in this tab.",
            )}
      </p>
      <RagCheckpointFile onRead={onRead} />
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
      {(setup || next) && (
        <section aria-labelledby={notesId}>
          <h4 id={notesId}>{t("Worksheet notes in this tab")}</h4>
          <dl className="interview-rag-notes">
            {setup && (
              <>
                <dt>{t("Setup and change")}</dt>
                <dd>{setup}</dd>
              </>
            )}
            {next && (
              <>
                <dt>{t("Limitation and next test")}</dt>
                <dd>{next}</dd>
              </>
            )}
          </dl>
        </section>
      )}
      {checkpoint && (
        <button
          type="button"
          className="button secondary"
          onClick={() => {
            onRead(null);
            details.current?.querySelector("summary")?.focus();
          }}
        >
          {t("Clear worksheet reference")}
        </button>
      )}
    </details>
  );
}
