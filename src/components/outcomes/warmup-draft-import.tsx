"use client";
import { useEffect, useRef, useState } from "react";
import { msg, useI18n } from "@/lib/i18n";
import {
  parseWarmupDraft,
  warmupDraftMaxBytes,
  warmupFieldLabels,
  type PortableWarmup,
} from "@/modules/outcomes/portable-warmup";

/** The owner key unmounts this local preview when identity changes; async file reads are fenced too. */
export function WarmupDraftImport({
  ownerId,
  busy,
  onApply,
}: {
  ownerId: string;
  busy: boolean;
  onApply: (draft: PortableWarmup, ownerId: string) => boolean;
}) {
  const { t } = useI18n(),
    epoch = useRef(0),
    live = useRef(true);
  const [preview, setPreview] = useState<PortableWarmup | null>(null),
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
  return (
    <details className="panel" aria-label={t("Review a saved warm-up draft")}>
      <summary>
        <strong>{t("Review a saved warm-up draft")}</strong>
      </summary>
      <p className="muted">
        {t(
          "Choose the reusable JSON file downloaded from interview warm-up. Reading it stays in this tab; nothing is saved or sent to AI.",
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
              const draft = parseWarmupDraft(new Uint8Array(await file.arrayBuffer()));
              if (live.current && stamp === epoch.current) setPreview(draft);
            } catch {
              if (live.current && stamp === epoch.current)
                setError(msg("Choose a valid RoleFoundry warm-up JSON file of 64 KiB or less."));
            } finally {
              if (live.current && stamp === epoch.current) setReading(false);
            }
          }}
        />
      </label>
      {reading && <p role="status">{t("Reading your warm-up draft…")}</p>}
      {error && (
        <p className="notice" role="alert">
          {t(error)}
        </p>
      )}
      {preview && (
        <>
          <details open>
            <summary>{t("Review warm-up contents")}</summary>
            <blockquote
              lang={preview.locale}
              style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
            >
              {preview.question}
            </blockquote>
            {Object.entries(warmupFieldLabels).map(([key, label]) => (
              <div key={key}>
                <strong>{t(label)}</strong>
                <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                  {preview.fields[key as keyof typeof warmupFieldLabels]}
                </p>
              </div>
            ))}
          </details>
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
