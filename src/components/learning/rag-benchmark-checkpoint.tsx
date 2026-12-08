"use client";

import { useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import {
  parseRagCheckpoint,
  ragCheckpointMaxBytes,
  summarizeRagBenchmark,
  type RagResults,
} from "@/modules/learning/rag-benchmark";

type ReadState =
  { status: "idle" | "reading" | "error" | "applied" } | { status: "preview"; results: RagResults };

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
  const [state, setState] = useState<ReadState>({ status: "idle" });
  const request = useRef(0);
  const preview = state.status === "preview" ? summarizeRagBenchmark(state.results) : null;

  async function read(file?: File) {
    const stamp = ++request.current;
    if (!file) {
      setState({ status: "idle" });
      return;
    }
    setState({ status: "reading" });
    try {
      if (file.size > ragCheckpointMaxBytes) throw new Error("Invalid RAG checkpoint.");
      const results = parseRagCheckpoint(new Uint8Array(await file.arrayBuffer()));
      if (stamp === request.current) setState({ status: "preview", results });
    } catch {
      if (stamp === request.current) setState({ status: "error" });
    }
  }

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
      <label>
        {t("Worksheet checkpoint file")}
        <input
          type="file"
          accept=".json,application/json"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            void read(file);
          }}
        />
      </label>
      {state.status === "reading" && <p role="status">{t("Reading the worksheet checkpoint…")}</p>}
      {state.status === "error" && (
        <p role="alert">{t("Choose a valid RoleFoundry worksheet checkpoint of 4 KB or less.")}</p>
      )}
      {state.status === "applied" && <p role="status">{t("Worksheet ratings restored.")}</p>}
      {preview && state.status === "preview" && (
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
              onApply(state.results);
              setState({ status: "applied" });
            }}
          >
            {hasRatings ? t("Replace ratings with checkpoint") : t("Restore worksheet ratings")}
          </button>
        </>
      )}
    </details>
  );
}
