"use client";
import { useEffect, useRef, useState } from "react";
import { msg, useI18n } from "@/lib/i18n";
import {
  warmupCourseReference,
  warmupDraftMaxBytes,
  warmupFieldLabels,
} from "@/modules/outcomes/portable-warmup";

import {
  parsePracticeFile,
  practiceFileWarmup,
  practiceReviewLabels,
  type PracticeFile,
} from "@/modules/outcomes/portable-review";
import { PastePracticeJson } from "./paste-practice-json";

/** The owner key unmounts this local preview when identity changes; async file reads are fenced too. */
export function WarmupDraftImport({
  ownerId,
  initialPreview,
  busy,
  onApply,
}: {
  ownerId: string;
  initialPreview?: PracticeFile;
  busy: boolean;
  onApply: (draft: PracticeFile, ownerId: string) => boolean;
}) {
  const { t } = useI18n(),
    epoch = useRef(0),
    live = useRef(true);
  const [startOpen] = useState(Boolean(initialPreview));
  const [preview, setPreview] = useState<PracticeFile | null>(initialPreview ?? null),
    [error, setError] = useState(""),
    [reading, setReading] = useState(false),
    [notice, setNotice] = useState(false);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      epoch.current++;
    };
  }, []);
  const invalidDraft = msg(
    "Choose a valid RoleFoundry warm-up or reader-review JSON file of 64 KiB or less.",
  );
  function previewBytes(bytes: Uint8Array) {
    setError("");
    setNotice(false);
    try {
      setPreview(parsePracticeFile(bytes));
      return true;
    } catch {
      setPreview(null);
      setError(invalidDraft);
      return false;
    }
  }
  const warmup = preview ? practiceFileWarmup(preview) : null;
  const course = warmup && warmupCourseReference(warmup);
  return (
    <details
      className="panel"
      open={startOpen || undefined}
      aria-label={t("Review a saved warm-up draft")}
    >
      <summary>
        <strong>{t("Review a saved warm-up draft")}</strong>
      </summary>
      <p className="muted">
        {t(
          "Choose a reusable JSON draft from interview warm-up or the RAG benchmark. The preview stays in this tab until you save.",
        )}
      </p>
      <p className="muted">
        {t(
          "You can also choose a returned reader-review JSON file. Review its original answer and unverified comments before applying.",
        )}
      </p>
      <label>
        {t("Warm-up draft file")}
        <input
          type="file"
          accept=".json,application/json"
          disabled={busy || reading}
          onChange={async (e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            const stamp = ++epoch.current;
            setPreview(null);
            setError("");
            setNotice(false);
            if (!file) return;
            setReading(true);
            try {
              if (file.size > warmupDraftMaxBytes) throw Error();
              const bytes = new Uint8Array(await file.arrayBuffer());
              if (live.current && stamp === epoch.current) previewBytes(bytes);
            } catch {
              if (live.current && stamp === epoch.current) setError(invalidDraft);
            } finally {
              if (live.current && stamp === epoch.current) setReading(false);
            }
          }}
        />
      </label>
      <PastePracticeJson disabled={busy || reading} onPreview={previewBytes} />
      {reading && <p role="status">{t("Reading your warm-up draft…")}</p>}
      {error && (
        <p className="notice" role="alert">
          {t(error)}
        </p>
      )}
      {preview && warmup && (
        <>
          <details open>
            <summary>{t("Review warm-up contents")}</summary>
            {course && <p>{t("Practice resource: {course}", { course })}</p>}
            <blockquote
              lang={warmup.locale}
              style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
            >
              {warmup.question}
            </blockquote>
            {Object.entries(warmupFieldLabels).map(([key, label]) => (
              <div key={key}>
                <strong>{t(label)}</strong>
                <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                  {warmup.fields[key as keyof typeof warmupFieldLabels]}
                </p>
              </div>
            ))}
          </details>
          {preview.format === "rolefoundry-practice-review" && (
            <section aria-label={t("Reader feedback (unverified)")}>
              <h3>{t("Reader feedback (unverified)")}</h3>
              <p className="muted">
                {t(
                  "These comments are personal observations, not verified employer feedback or a hiring score.",
                )}
              </p>
              {Object.entries(practiceReviewLabels).map(([key, label]) => (
                <div key={key}>
                  <strong>{t(label)}</strong>
                  <p
                    lang={preview.locale}
                    style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
                  >
                    {preview.comments[key as keyof typeof practiceReviewLabels]}
                  </p>
                </div>
              ))}
            </section>
          )}
          <p className="muted">
            {t(
              "Imported warm-ups are practice notes. Review the form and save only when you choose.",
            )}
          </p>
          <button
            type="button"
            className="button secondary"
            disabled={busy}
            onClick={() => {
              if (onApply(preview, ownerId)) {
                setPreview(null);
                setNotice(true);
              }
            }}
          >
            {t("Use this warm-up draft")}
          </button>
        </>
      )}
      {notice && <p role="status">{t("Draft placed in the form. Review it before saving.")}</p>}
    </details>
  );
}
