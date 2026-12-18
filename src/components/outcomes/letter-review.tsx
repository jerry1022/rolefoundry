"use client";

import { useMemo, useState, type RefObject } from "react";
import { ChevronDown, FileCheck2 } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import type { ResumeVersion } from "@/modules/resume/model";
import {
  letterLimit,
  letterMention,
  letterPercentages,
  letterText,
  repeatedLetterLines,
  type LetterRange,
} from "@/modules/outcomes/letter-review";
import styles from "./letter-review.module.css";

type Props = {
  letter: string;
  company: string;
  title: string;
  field: RefObject<HTMLTextAreaElement | null>;
  version: ResumeVersion | null;
  busy: boolean;
};

export function LetterReview(props: Props) {
  const { t } = useI18n();
  const [opened, setOpened] = useState(false);
  return (
    <details
      className={styles.panel}
      id="packet-letter-review"
      onToggle={(event) => {
        if (event.currentTarget.open) setOpened(true);
      }}
    >
      <summary>
        <FileCheck2 size={19} aria-hidden="true" />
        {t("Check the letter before applying")}
        <ChevronDown size={18} aria-hidden="true" />
      </summary>
      {opened && <ReviewBody {...props} />}
    </details>
  );
}

function ReviewBody({ letter, company, title, field, version, busy }: Props) {
  const { t } = useI18n();
  const [cap, setCap] = useState("");
  const [shown, setShown] = useState(5);
  const text = letterText(letter);
  const limit = letterLimit(text, cap);
  const repeats = useMemo(() => repeatedLetterLines(text), [text]);
  const percentages = useMemo(
    () => letterPercentages(text, version?.content.facts ?? []),
    [text, version],
  );
  function locate(range: LetterRange) {
    const input = field.current;
    if (!input || input.disabled || input.value !== text) return;
    input.focus({ preventScroll: true });
    input.setSelectionRange(range.start, range.end);
    input.scrollIntoView({ block: "center" });
  }
  const jump = (range: LetterRange, label: string) => (
    <button className="text-link" disabled={busy} type="button" onClick={() => locate(range)}>
      {label}
    </button>
  );
  return (
    <>
      <p className="muted">
        {t("These checks run in this tab. Only you can edit or send the letter.")}
      </p>
      <div className={styles.grid}>
        <section>
          <h4>{t("Role and company in your letter")}</h4>
          {[title, company].map((label, i) => {
            if (!label) return null;
            const range = letterMention(text, label);
            return (
              <div key={i} className={styles.target}>
                <strong dir="auto">{label}</strong>
                {range ? (
                  jump(range, i === 0 ? t("Select role title") : t("Select company name"))
                ) : (
                  <span>{t("Exact wording missing. Check the intended recipient.")}</span>
                )}
              </div>
            );
          })}
        </section>
        <section>
          <h4>{t("Application form length")}</h4>
          <label>
            {t("Character limit from the form (optional)")}
            <input
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={12}
              value={cap}
              onChange={(e) => setCap(e.target.value)}
              aria-invalid={limit?.invalid ?? false}
              aria-describedby="letter-cap-count"
            />
          </label>
          <p id="letter-cap-count" role="status">
            {limit?.invalid
              ? t("Enter a whole number from 1 to 999999.")
              : !limit
                ? t("{n} characters in this draft", { n: text.length })
                : limit.remaining < 0
                  ? t("{n} over the limit", { n: -limit.remaining })
                  : t("{n} characters left", { n: limit.remaining })}
          </p>
          {limit &&
            !limit.invalid &&
            limit.excess &&
            jump(limit.excess, t("Select text beyond the limit"))}
          <p className="muted">
            {t(
              "Counted like a browser text box. Some forms count emoji or line breaks differently.",
            )}
          </p>
        </section>
      </div>
      <section>
        <h4>
          {t("Repeated lines")} · {repeats.length}
        </h4>
        {repeats.length === 0 ? (
          <p>{t("No repeated nonblank lines.")}</p>
        ) : (
          <ul>
            {repeats.slice(0, shown).map((row) => (
              <li key={row.start}>
                {jump(
                  row,
                  t("Select line {line} repeated from line {first}", {
                    line: row.line,
                    first: row.original,
                  }),
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      {percentages.length > 0 && (
        <section>
          <h4>
            {t("Percentages to verify")} · {percentages.length}
          </h4>
          <p className="muted">
            {version
              ? t(
                  "Compare each percentage with the first completed resume entry containing the same figure. Check the context, timeframe and your contribution.",
                )
              : t("Check each figure against your own records. No resume is linked to this draft.")}
          </p>
          <ul>
            {percentages.slice(0, shown).map((row) => (
              <li key={row.start}>
                {jump(
                  row,
                  t("Select {figure} on line {line}", { figure: row.text, line: row.line }),
                )}
                {row.source ? (
                  <blockquote dir="auto">{row.source}</blockquote>
                ) : (
                  version && <p>{t("No matching percentage in completed resume entries.")}</p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {Math.max(repeats.length, percentages.length) > shown && (
        <button type="button" className="button secondary" onClick={() => setShown((n) => n + 5)}>
          {t("Show more letter checks")}
        </button>
      )}
    </>
  );
}
