"use client";

import { useId, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { warmupDraftMaxBytes } from "@/modules/outcomes/portable-warmup";

export function PastePracticeJson({
  disabled,
  onPreview,
}: {
  disabled: boolean;
  onPreview: (bytes: Uint8Array) => boolean;
}) {
  const { t } = useI18n();
  const id = useId();
  const [text, setText] = useState("");
  return (
    <details>
      <summary>{t("Paste a reusable draft (JSON)")}</summary>
      <label htmlFor={id}>{t("Practice draft JSON")}</label>
      <textarea
        id={id}
        rows={4}
        autoComplete="off"
        spellCheck={false}
        maxLength={warmupDraftMaxBytes + 1}
        value={text}
        disabled={disabled}
        onChange={(event) => setText(event.target.value)}
      />
      <button
        type="button"
        className="button secondary"
        disabled={disabled || !text.trim()}
        onClick={() => {
          if (onPreview(new TextEncoder().encode(text))) setText("");
        }}
      >
        {t("Preview pasted draft")}
      </button>
    </details>
  );
}
