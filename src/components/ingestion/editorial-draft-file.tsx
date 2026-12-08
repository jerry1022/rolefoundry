"use client";

import { useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import {
  editorialDraftMaxBytes,
  reviewedJobDraftFromPackage,
} from "@/modules/ingestion/editorial-draft";

type Context = Parameters<typeof reviewedJobDraftFromPackage>[1];
type Draft = ReturnType<typeof reviewedJobDraftFromPackage>;
type FileState =
  { status: "idle" | "reading" | "invalid" | "applied" } | { status: "ready"; draft: Draft };

export function EditorialDraftFile({
  review,
  onApply,
}: {
  review: Context;
  onApply: (draft: Draft) => void;
}) {
  const { t } = useI18n();
  const [state, setState] = useState<FileState>({ status: "idle" });
  const request = useRef(0);

  async function open(file?: File) {
    const stamp = ++request.current;
    if (!file) {
      setState({ status: "idle" });
      return;
    }
    setState({ status: "reading" });
    try {
      if (file.size > editorialDraftMaxBytes) throw new Error("Invalid job draft package.");
      const draft = reviewedJobDraftFromPackage(new Uint8Array(await file.arrayBuffer()), review);
      if (stamp === request.current) setState({ status: "ready", draft });
    } catch {
      if (stamp === request.current) setState({ status: "invalid" });
    }
  }

  return (
    <details>
      <summary>{t("Load reviewed job metadata")}</summary>
      <p className="muted">{t("Choose the JSON package for this review and preview version.")}</p>
      <label>
        {t("Reviewed job draft package (JSON)")}
        <input
          type="file"
          accept=".json,application/json"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            void open(file);
          }}
        />
      </label>
      {state.status === "reading" && <p role="status">{t("Reading the job draft…")}</p>}
      {state.status === "invalid" && (
        <p role="alert">
          {t("This file does not contain a valid draft for the current review and source.")}
        </p>
      )}
      {state.status === "ready" && (
        <>
          <p className="muted">
            {t("Replace the editable metadata for {title}.", { title: state.draft.title })}
          </p>
          <button
            type="button"
            className="button secondary"
            onClick={() => {
              onApply(state.draft);
              setState({ status: "applied" });
            }}
          >
            {t("Use this job draft")}
          </button>
        </>
      )}
      {state.status === "applied" && (
        <p role="status">{t("Editorial draft loaded. Review the fields before publishing.")}</p>
      )}
    </details>
  );
}
