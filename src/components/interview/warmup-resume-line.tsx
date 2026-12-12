"use client";

import { lazy, Suspense, useRef, useState } from "react";
import { useI18n, useLocaleChange } from "@/lib/i18n";
import { downloadFile } from "@/lib/download-file";

const WarmupLineJobs = lazy(() => import("./warmup-line-jobs"));

export type ResumeLineDraft = {
  action: string;
  evidence: string;
  text: string;
  practice: boolean;
  simulation: boolean;
};

const oneLine = (value: string) => value.replace(/\s+/gu, " ").trim();

function combine(action: string, evidence: string) {
  const first = oneLine(action);
  const second = oneLine(evidence);
  if (first === second) return first;
  if (/[。！？.!?]$/u.test(first)) return first + " " + second;
  return first + " — " + second;
}

export function WarmupResumeLine({
  action,
  evidence,
  practice,
  simulation,
  line,
  onChange,
}: {
  action: string;
  evidence: string;
  practice: boolean;
  simulation: boolean;
  line?: ResumeLineDraft;
  onChange: (line: ResumeLineDraft | undefined) => void;
}) {
  const { loading: switching } = useLocaleChange();
  const { t } = useI18n();
  const [showJobs, setShowJobs] = useState(false);
  const editor = useRef<HTMLTextAreaElement>(null);
  const [copy, setCopy] = useState<{ value: string; ok: boolean }>();
  const ready = Boolean(action.trim() && evidence.trim());
  const stale = line && (line.action !== action || line.evidence !== evidence);
  const prefix = line?.simulation
    ? t("Simulated exercise")
    : line?.practice
      ? t("Practice project")
      : "";
  const text = line && oneLine(line.text);
  const output = text ? [prefix, text].filter(Boolean).join(" · ") : "";

  function build() {
    if (!ready) return;
    if (
      line &&
      line.text !== combine(line.action, line.evidence) &&
      !window.confirm(t("Replace your edited resume line with the current action and result?"))
    )
      return;
    setShowJobs(false);
    onChange({ action, evidence, practice, simulation, text: combine(action, evidence) });
    setCopy(undefined);
    requestAnimationFrame(() => editor.current?.focus());
  }
  async function copyLine() {
    try {
      await navigator.clipboard.writeText(output);
      setCopy({ value: output, ok: true });
    } catch {
      setCopy({ value: output, ok: false });
    }
  }
  return (
    <details className="warmup-draft-scope warmup-resume-line">
      <summary>{t("Turn this answer into a resume line")}</summary>
      <p className="muted">
        {t(
          "Combine your action and result, then edit for accuracy. Remove confidential details and keep only claims you can support.",
        )}
      </p>
      {!ready && (
        <button
          className="text-link"
          type="button"
          onClick={() =>
            document.getElementById(action.trim() ? "warmup-evidence" : "warmup-action")?.focus()
          }
        >
          {action.trim()
            ? t("Add an outcome or evidence first")
            : t("Describe your own action first")}
        </button>
      )}
      {stale && (
        <p role="status">{t("Your answer changed. This line still uses the earlier wording.")}</p>
      )}
      {ready && (!line || stale) && (
        <button type="button" className="button secondary" onClick={build}>
          {line ? t("Rebuild from this answer") : t("Combine action and result")}
        </button>
      )}
      {line && (
        <>
          <label>
            {t("Edit resume line")}
            <textarea
              className="text-input"
              rows={4}
              ref={editor}
              autoComplete="off"
              maxLength={8100}
              value={line.text}
              onChange={(event) => {
                setCopy(undefined);
                setShowJobs(false);
                onChange({ ...line, text: event.currentTarget.value });
              }}
            />
          </label>
          {prefix && (
            <p className="muted">
              {t(
                "The project label stays in the exported line. Describe your practice separately from employment.",
              )}
            </p>
          )}
          <blockquote>{output}</blockquote>
          <div className="button-row">
            <button
              type="button"
              className="button secondary"
              disabled={!output || !!switching}
              onClick={() => void copyLine()}
            >
              {t("Copy resume line")}
            </button>
            <button
              type="button"
              className="button secondary"
              disabled={!output || !!switching}
              onClick={() =>
                downloadFile("resume-line.txt", output + "\n", "text/plain;charset=utf-8")
              }
            >
              {t("Download resume line (TXT)")}
            </button>
            <button
              type="button"
              className="text-link"
              onClick={() => {
                if (window.confirm(t("Discard this line? Your practice answer will stay."))) {
                  setCopy(undefined);
                  setShowJobs(false);
                  onChange(undefined);
                }
              }}
            >
              {t("Discard resume line")}
            </button>
          </div>
          {copy?.value === output &&
            (copy.ok ? (
              <p role="status">{t("Resume line copied.")}</p>
            ) : (
              <p role="alert">{t("Copy the preview manually or download the text file.")}</p>
            ))}
          <small className="muted">
            {t("This line stays on this page and is omitted from the other practice downloads.")}
          </small>
          {process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" && text && (
            <>
              <div>
                <button
                  type="button"
                  className="text-link"
                  aria-expanded={showJobs}
                  onClick={() => setShowJobs(!showJobs)}
                >
                  {t("Find roles from this line privately")}
                </button>
              </div>
              {showJobs && (
                <Suspense fallback={<p role="status">{t("Loading public requirements…")}</p>}>
                  <WarmupLineJobs line={text} />
                </Suspense>
              )}
            </>
          )}
        </>
      )}
    </details>
  );
}
