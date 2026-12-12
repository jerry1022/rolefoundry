"use client";

import { useState } from "react";
import { useI18n, useLocaleChange } from "@/lib/i18n";

export function WorkSampleTalkingPoints({
  ready,
  notes,
}: {
  ready: boolean;
  notes: { label: string; value: string }[];
}) {
  const { loading: switching } = useLocaleChange();
  const { t } = useI18n();
  const [copy, setCopy] = useState<{ text: string; ok: boolean }>();
  const text = notes.map(({ label, value }) => `${label}\n${value}`).join("\n\n");

  async function copyNotes() {
    try {
      await navigator.clipboard.writeText(text);
      setCopy({ text, ok: true });
    } catch {
      setCopy({ text, ok: false });
    }
  }

  return (
    <details className="warmup-draft-scope">
      <summary>{t("Prepare interview talking points")}</summary>
      <p className="muted">
        {t(
          "Use these notes to rehearse a one-minute answer. Say when you used simulated data, and explain one limitation.",
        )}
      </p>
      {ready ? (
        <>
          <textarea
            aria-label={t("Interview talking points")}
            className="text-input"
            rows={7}
            value={text}
            readOnly
          />
          <button className="button secondary" type="button" disabled={!!switching} onClick={() => void copyNotes()}>
            {t("Copy interview talking points")}
          </button>
          {copy?.text === text && (
            <p role="status" className="muted">
              {copy.ok
                ? t("Copied to clipboard")
                : t("Select and copy the talking points manually.")}
            </p>
          )}
        </>
      ) : (
        <p className="muted">
          {t("Record what you did and what you observed to build your notes.")}
        </p>
      )}
    </details>
  );
}
