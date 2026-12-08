"use client";

import { useState } from "react";
import { useI18n } from "@/lib/i18n";
import { summarizeRagBenchmark, type RagResults } from "@/modules/learning/rag-benchmark";
import { RagCheckpointFile } from "./rag-checkpoint-file";

export function RagBenchmarkCheckpoint({
  hasRatings,
  onApply,
  onDownload,
}: {
  hasRatings: boolean;
  onApply: (results: RagResults) => void;
  onDownload: () => void;
}) {
  const { t, fmt } = useI18n();
  const [results, setResults] = useState<RagResults | null>(null);
  const [applied, setApplied] = useState(false);
  const preview = results && summarizeRagBenchmark(results);

  return (
    <details className="learning-rag-checkpoint">
      <summary>{t("Resume this worksheet later")}</summary>
      <p className="muted">
        {t(
          "Save a checkpoint with your ratings, including partially scored questions. To resume, open that file here.",
        )}
      </p>
      <div className="learning-actions">
        <button
          type="button"
          className="button secondary"
          onClick={onDownload}
          disabled={!hasRatings}
        >
          {t("Download worksheet checkpoint (JSON)")}
        </button>
      </div>
      <RagCheckpointFile
        onRead={(next) => {
          setApplied(false);
          setResults(next);
        }}
      />
      {applied && <p role="status">{t("Worksheet ratings restored.")}</p>}
      {preview && results && (
        <>
          <p role="status">
            {t("{paired} fully scored · {partial} partially scored", {
              paired: fmt.number(preview.paired),
              partial: fmt.number(
                preview.cases.filter(({ baseline, reranked }) => !!baseline !== !!reranked).length,
              ),
            })}
          </p>
          <button
            type="button"
            className="button secondary"
            onClick={() => {
              onApply(results);
              setResults(null);
              setApplied(true);
            }}
          >
            {hasRatings ? t("Replace ratings with checkpoint") : t("Restore worksheet ratings")}
          </button>
        </>
      )}
    </details>
  );
}
