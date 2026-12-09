"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useI18n } from "@/lib/i18n";
import {
  editorialDraftMaxBytes,
  findReviewedJobDraft,
  parseReviewedJobDraftPackage,
  type ReviewedJobDraftContext,
  type ReviewedJobDraftPackage,
} from "@/modules/ingestion/editorial-draft";
import type { JobDraft } from "@/modules/jobs/model";

type FileState =
  { status: "idle" | "reading" | "invalid" } | { status: "loaded"; data: ReviewedJobDraftPackage };
const DraftWorkspace = createContext<{
  state: FileState;
  open: (file?: File) => Promise<void>;
} | null>(null);

export function EditorialDraftWorkspace({ children }: { children: ReactNode }) {
  const [state, setState] = useState<FileState>({ status: "idle" });
  const request = useRef(0);
  useEffect(
    () => () => {
      request.current++;
    },
    [],
  );

  async function open(file?: File) {
    const stamp = ++request.current;
    if (!file) {
      setState({ status: "idle" });
      return;
    }
    setState({ status: "reading" });
    try {
      if (file.size > editorialDraftMaxBytes) throw new Error("Invalid job draft package.");
      const data = parseReviewedJobDraftPackage(new Uint8Array(await file.arrayBuffer()));
      if (stamp === request.current) setState({ status: "loaded", data });
    } catch {
      if (stamp === request.current) setState({ status: "invalid" });
    }
  }

  return <DraftWorkspace.Provider value={{ state, open }}>{children}</DraftWorkspace.Provider>;
}

export function EditorialDraftFile({
  review,
  onApply,
}: {
  review: ReviewedJobDraftContext;
  onApply: (draft: JobDraft) => void;
}) {
  const { t } = useI18n();
  const workspace = useContext(DraftWorkspace);
  const [applied, setApplied] = useState<JobDraft>();
  if (!workspace) return null;
  const { state, open } = workspace;
  let draft: JobDraft | undefined;
  let invalid = state.status === "invalid";
  if (state.status === "loaded") {
    try {
      draft = findReviewedJobDraft(state.data, review);
    } catch {
      invalid = true;
    }
  }

  return (
    <div>
      <details>
        <summary>{t("Load reviewed job metadata")}</summary>
        <p className="muted">
          {t("Load a JSON package once to use its drafts across reviews in this tab.")}
        </p>
        <label>
          {t("Reviewed job draft package (JSON)")}
          <input
            type="file"
            accept=".json,application/json"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void open(file);
            }}
          />
        </label>
        {state.status !== "idle" && (
          <button type="button" className="text-link" onClick={() => void open()}>
            {t("Clear loaded draft package")}
          </button>
        )}
      </details>
      {state.status === "reading" && <p role="status">{t("Reading the job draft…")}</p>}
      {invalid && (
        <p role="alert">
          {t("This file does not contain a valid draft for the current review and source.")}
        </p>
      )}
      {state.status === "loaded" && !invalid && !draft && (
        <p className="muted">{t("The loaded package has no draft for this opening.")}</p>
      )}
      {draft &&
        (applied === draft ? (
          <p role="status">{t("Editorial draft loaded. Review the fields before publishing.")}</p>
        ) : (
          <>
            <p className="muted">
              {t("Replace the editable metadata for {title}.", { title: draft.title })}
            </p>
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                onApply(draft);
                setApplied(draft);
              }}
            >
              {t("Use this job draft")}
            </button>
          </>
        ))}
    </div>
  );
}
