"use client";
import { useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import styles from "./warmup-revision.module.css";
import { personalQuestionSchema } from "@/modules/outcomes/portable-warmup";

export function PersonalQuestion({
  value,
  onChange,
  onPractice,
}: {
  value: string;
  onChange: (value: string) => void;
  onPractice: (question: string) => void;
}) {
  const { t } = useI18n();
  const panel = useRef<HTMLDetailsElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const [invalid, setInvalid] = useState(false);
  return (
    <details className={styles.panel} ref={panel}>
      <summary>{t("Practice my own question")}</summary>
      <p id="personal-question-hint">
        {t(
          "Leave out confidential details. Your question stays in this tab unless you copy or download it. Read-aloud is off for personal questions.",
        )}
      </p>
      <label htmlFor="personal-question">{t("My interview question")}</label>
      <textarea
        id="personal-question"
        ref={input}
        aria-describedby="personal-question-hint personal-question-limit"
        aria-invalid={invalid}
        autoComplete="off"
        spellCheck={false}
        rows={3}
        value={value}
        onChange={(event) => {
          setInvalid(false);
          onChange(event.currentTarget.value);
        }}
      />
      <p
        id="personal-question-limit"
        className={invalid ? "notice warning" : "muted"}
        role={invalid ? "alert" : undefined}
      >
        {t("Use 4–2,000 characters of plain text.")}
      </p>
      <button
        type="button"
        className="button secondary"
        onClick={() => {
          const parsed = personalQuestionSchema.safeParse(value.trim());
          if (!parsed.success) {
            setInvalid(true);
            input.current?.focus();
            return;
          }
          onPractice(parsed.data);
          onChange("");
          if (panel.current) panel.current.open = false;
        }}
      >
        {t("Practice this question")}
      </button>
    </details>
  );
}
