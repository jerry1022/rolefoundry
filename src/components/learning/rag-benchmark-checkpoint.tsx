"use client";

import { useState } from "react";
import { useI18n } from "@/lib/i18n";
import {
  summarizeRagBenchmark,
  type RagWorksheetCheckpoint,
} from "@/modules/learning/rag-benchmark";
import { RagCheckpointFile } from "./rag-checkpoint-file";

export function RagBenchmarkCheckpoint({
  hasRatings,
  hasNotes,
  onApply,
  onDownload,
}: {
  hasRatings: boolean;
  hasNotes: boolean;
  onApply: (checkpoint: RagWorksheetCheckpoint) => void;
  onDownload: () => void;
}) {
  const { t, fmt } = useI18n();
  const [checkpoint, setCheckpoint] = useState<RagWorksheetCheckpoint | null>(null);
  const [restored, setRestored] = useState<"worksheet" | "ratings" | null>(null);
  const preview = checkpoint && summarizeRagBenchmark(checkpoint.results);
  const hasWork = hasRatings || hasNotes;
  const applyLabel = checkpoint?.notes
    ? hasWork
      ? t("Replace worksheet with checkpoint")
      : t("Restore worksheet")
    : hasRatings
      ? t("Replace ratings with checkpoint")
      : t("Restore worksheet ratings");

  return (
    <details className="learning-rag-checkpoint">
      <summary>{t("Resume this worksheet later")}</summary>
      <p className="muted">
        {t(
          "Save your ratings and notes to a checkpoint file. Open it here to resume the worksheet later.",
        )}
      </p>
      <div className="learning-actions">
        <button type="button" className="button secondary" onClick={onDownload} disabled={!hasWork}>
          {t("Download worksheet checkpoint (JSON)")}
        </button>
      </div>
      <RagCheckpointFile
        onRead={(next) => {
          setRestored(null);
          setCheckpoint(next);
        }}
      />
      {restored && (
        <p role="status">
          {restored === "worksheet"
            ? t("Worksheet ratings and notes restored.")
            : t("Worksheet ratings restored.")}
        </p>
      )}
      {preview && checkpoint && (
        <>
          <p role="status">
            {t("{paired} fully scored · {partial} partially scored", {
              paired: fmt.number(preview.paired),
              partial: fmt.number(
                preview.cases.filter(({ baseline, reranked }) => !!baseline !== !!reranked).length,
              ),
            })}
            {checkpoint.notes && <> · {t("Includes worksheet notes")}</>}
          </p>
          {hasNotes && !checkpoint.notes && (
            <p className="muted">
              {t("Restoring ratings from this file keeps your current notes.")}
            </p>
          )}
          <button
            type="button"
            className="button secondary"
            onClick={() => {
              onApply(checkpoint);
              setCheckpoint(null);
              setRestored(checkpoint.notes ? "worksheet" : "ratings");
            }}
          >
            {applyLabel}
          </button>
        </>
      )}
    </details>
  );
}
