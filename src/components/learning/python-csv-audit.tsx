"use client";

import { useState } from "react";
import { msg, useI18n } from "@/lib/i18n";
import styles from "./python-csv-audit.module.css";

const tickets = [
  ["A", "12"],
  ["B", "8"],
  ["A", "20"],
  ["C", ""],
  ["D", "0"],
  ["B", "-2"],
  ["C", "5"],
  ["", "7"],
];
const policies = [
  { label: msg("Keep the first valid row"), total: 25 },
  { label: msg("Keep the last valid row"), total: 33 },
];

export function PythonCsvAudit() {
  const { t } = useI18n();
  const [answers, setAnswers] = useState(["", ""]);
  const [checked, setChecked] = useState(false);
  const correct = policies.map(({ total }, i) => total === Number(answers[i]));
  return (
    <details className={`panel ${styles.audit}`}>
      <summary>{t("Try the ticket audit")}</summary>
      <p>
        {t(
          "Ignore missing IDs, missing minutes and negative values. Zero is valid. Use file order. What is the total time under each rule?",
        )}
      </p>
      <table>
        <thead>
          <tr>
            <th scope="col">{t("CSV line")}</th>
            <th scope="col">{t("Ticket ID")}</th>
            <th scope="col">{t("Minutes")}</th>
          </tr>
        </thead>
        <tbody>
          {tickets.map(([ticket, duration], i) => (
            <tr key={i}>
              <th scope="row">{i + 2}</th>
              <td>{ticket || t("Missing cell")}</td>
              <td>{duration || t("Missing cell")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className={styles.inputs}>
        {policies.map(({ label }, i) => (
          <label key={label}>
            {t(label)}
            <input
              className="text-input"
              type="text"
              autoComplete="off"
              inputMode="numeric"
              maxLength={3}
              value={answers[i]}
              onChange={(e) => {
                setChecked(false);
                setAnswers(
                  answers.map((value, index) =>
                    index === i ? e.target.value.normalize("NFKC") : value,
                  ),
                );
              }}
            />
          </label>
        ))}
      </div>
      <div className="learning-actions">
        <button
          type="button"
          className="button secondary"
          disabled={!answers.every((n) => /^\d{1,3}$/.test(n))}
          onClick={() => setChecked(true)}
        >
          {t("Check my totals")}
        </button>
        <button
          type="button"
          className="text-link"
          onClick={() => {
            setAnswers(["", ""]);
            setChecked(false);
          }}
        >
          {t("Start over")}
        </button>
      </div>
      <div role="status" aria-atomic="true">
        {checked &&
          (correct.every(Boolean) ? (
            <p className={styles.result}>
              {t(
                "Correct. A changes from 12 to 20 minutes. Without timestamps, the last row may not be the most recent update.",
              )}
            </p>
          ) : (
            <div className={styles.result}>
              {!correct[0] && (
                <p>{t("First valid row · Keep 12 for A. C first has a valid value on line 8.")}</p>
              )}
              {!correct[1] && (
                <p>
                  {t(
                    "Last valid row · Keep 20 for A. The negative update cannot replace B’s 8 minutes.",
                  )}
                </p>
              )}
            </div>
          ))}
      </div>
    </details>
  );
}
