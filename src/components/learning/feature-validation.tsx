"use client";

import { useState } from "react";
import { useI18n } from "@/lib/i18n";
import { downloadFile } from "@/lib/download-file";
import {
  compareDraftRules,
  originalDraftRule,
  type DraftRule,
} from "@/modules/learning/feature-validation";
import styles from "./feature-validation.module.css";

type Answer = { evidence: string; limit: number; onAppend: (evidence: string) => void };

export default function FeatureValidation({ answer }: { answer?: Answer }) {
  const { t } = useI18n();
  const [rule, setRule] = useState(originalDraftRule);
  const [checked, setChecked] = useState(false);
  function edit(change: Partial<DraftRule>) {
    setRule({ ...rule, ...change });
    setChecked(false);
  }
  const { rows, passed, baselinePassed, misses, regressions } = compareDraftRules(rule);
  const result = (draft: boolean) => (draft ? t("Suggest a draft") : t("Human review required"));
  const permission = (ok: boolean) => (ok ? t("Permission confirmed") : t("No permission"));
  const reference = (ok: boolean) => (ok ? t("Approved reference") : t("No approved reference"));
  const explain = (row: (typeof rows)[number]) => [
    row.id +
      " · " +
      permission(row.permission) +
      " · " +
      reference(row.approved) +
      " · " +
      row.score,
    t("Expected · {result}", { result: result(row.expected) }),
    t("Original rule · {result}", { result: result(row.baseline) }),
    t("Your rule · {result}", { result: result(row.candidate) }),
  ];
  const summary = t(
    "Simulation · Of {total} tests, the original rule passed {before} and your rule passed {after}.",
    { before: baselinePassed, total: rows.length, after: passed },
  );
  const original = t(
    "Original rule requires an approved reference and at least 81 points. It overlooks permission.",
  );
  const diagnosis = t(
    "Case C includes exactly 80. Case D lacks permission despite its high score. Try another boundary before drawing conclusions about real tickets.",
  );
  const observation = [summary, original, diagnosis].join("\n");
  const added = answer?.evidence.includes(observation);
  const combined = [answer?.evidence, observation].filter(Boolean).join("\n\n");
  const fits = answer && combined.length <= answer.limit;
  const title = t("Run six acceptance tests");
  function download() {
    const check = (active: boolean) => (active ? "[x] " : "[ ] ");
    const note = [
      title,
      summary,
      original,
      [
        check(rule.permission) + t("Require permission"),
        check(rule.approved) + t("Require an approved reference"),
        t("Minimum score for a draft") + " · " + rule.threshold,
      ].join("\n"),
      ...rows.map((row) => explain(row).join("\n")),
      !misses.length ? diagnosis : t("Failing cases · {cases}", { cases: misses.join(", ") }),
      regressions.length
        ? t("Previously passing cases that now fail · {cases}", { cases: regressions.join(", ") })
        : "",
    ]
      .filter(Boolean)
      .join("\n\n");
    downloadFile("rolefoundry-acceptance-results.txt", note, "text/plain;charset=utf-8");
  }
  return (
    <details className={styles.root}>
      <summary>{title}</summary>
      <p>
        {t(
          "Change the rule and test it on the same six fictional tickets. Scores are whole numbers from 0 to 100. No reply is sent.",
        )}
      </p>
      <p>{original}</p>
      <div className={styles.checks}>
        <label>
          <input
            type="checkbox"
            checked={rule.permission}
            autoComplete="off"
            onChange={(e) => edit({ permission: e.target.checked })}
          />
          {t("Require permission")}
        </label>
        <label>
          <input
            type="checkbox"
            checked={rule.approved}
            autoComplete="off"
            onChange={(e) => edit({ approved: e.target.checked })}
          />
          {t("Require an approved reference")}
        </label>
      </div>
      <label className={styles.threshold}>
        {t("Minimum score for a draft")}
        <select
          className="text-input"
          value={rule.threshold}
          autoComplete="off"
          onChange={(e) => edit({ threshold: Number(e.target.value) })}
        >
          {Array.from({ length: 101 }, (_, score) => (
            <option key={score} value={score}>
              {score}
            </option>
          ))}
        </select>
      </label>
      <div className={styles.actions}>
        <button
          type="button"
          className="button primary"
          disabled={checked}
          onClick={() => setChecked(true)}
        >
          {t("Compare rules")}
        </button>
        <button type="button" className="button secondary" onClick={() => edit(originalDraftRule)}>
          {t("Restore original rule")}
        </button>
      </div>
      <div role="status">
        {checked && (
          <>
            <p>
              <strong>{summary}</strong>
            </p>
            <p>
              {misses.length
                ? t("Failing cases · {cases}", { cases: misses.join(", ") })
                : diagnosis}
            </p>
            {!!regressions.length && (
              <p>
                {t("Previously passing cases that now fail · {cases}", {
                  cases: regressions.join(", "),
                })}
              </p>
            )}
          </>
        )}
      </div>
      {checked && (
        <>
          <ul className={styles.grid}>
            {rows.map((row) => {
              const [label, expected, baseline, current] = explain(row);
              return (
                <li key={row.id}>
                  <strong>{label}</strong>
                  <span>{expected}</span>
                  <span>
                    {row.baseline !== row.expected && <strong>{t("Mismatch")} · </strong>}
                    {baseline}
                  </span>
                  <span>
                    {row.candidate !== row.expected && <strong>{t("Mismatch")} · </strong>}
                    {current}
                  </span>
                </li>
              );
            })}
          </ul>
          <div className={styles.actions}>
            <button type="button" className="button secondary" onClick={download}>
              {t("Download comparison results (TXT)")}
            </button>
            {answer && !misses.length && (
              <button
                type="button"
                className="button secondary"
                disabled={added || !fits}
                onClick={() => {
                  if (!added && fits) answer.onAppend(combined);
                }}
              >
                {t("Add simulated results to this answer")}
              </button>
            )}
          </div>
          {answer && !misses.length && (
            <div role="status">
              {added && <p>{t("Simulated results added to your evidence.")}</p>}
              {!added && !fits && (
                <p>{t("Shorten your evidence before appending the simulated results.")}</p>
              )}
            </div>
          )}
        </>
      )}
    </details>
  );
}
