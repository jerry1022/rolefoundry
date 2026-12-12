"use client";

import styles from "./pytorch-results.module.css";
import { useState } from "react";
import { useI18n } from "@/lib/i18n";

export function PytorchResults() {
  const { t } = useI18n();
  const [counts, setCounts] = useState(["", ""]);
  const valid = counts.every((value) => /^(?:[0-9]|[1-4][0-9]|50)$/.test(value));
  const [horizontal, vertical] = counts.map(Number);
  const correct = horizontal + vertical;

  return (
    <details className={`panel ${styles.panel}`}>
      <summary>{t("Read the classifier results")}</summary>
      <p>
        {t(
          "Each split has 50 images per direction. Enter the top-left and bottom-right counts from the classifier matrix. These numbers stay on this page.",
        )}
      </p>
      <div className="learning-actions">
        <button type="button" className="button secondary" onClick={() => setCounts(["33", "36"])}>
          {t("Try example counts (33 and 36)")}
        </button>
        <button type="button" className="button secondary" onClick={() => setCounts(["", ""])}>
          {t("Clear counts")}
        </button>
      </div>
      <div className={styles.counts}>
        {[t("Horizontal correct"), t("Vertical correct")].map((label, index) => (
          <label key={index}>
            {label}
            <input
              type="text"
              inputMode="numeric"
              autoComplete="off"
              size={4}
              maxLength={3}
              value={counts[index]}
              onChange={(event) =>
                setCounts(counts.map((value, i) => (i === index ? event.target.value : value)))
              }
            />
            <span aria-hidden="true" className={styles.track}>
              <span style={{ width: valid ? Number(counts[index]) * 2 + "%" : "0%" }} />
            </span>
          </label>
        ))}
      </div>
      <div className={styles.results} role="status" aria-atomic="true">
        {valid ? (
          <>
            <p>
              <strong>{t("Classifier {score}/100 · Baseline 50/100", { score: correct })}</strong>
            </p>
            <p>
              {t("Missed {horizontal} horizontal and {vertical} vertical images.", {
                horizontal: 50 - horizontal,
                vertical: 50 - vertical,
              })}
            </p>
            <p>
              {correct <= 50
                ? t(
                    "The model did not beat the baseline. Check the labels and compare training and validation errors before changing the network.",
                  )
                : correct === 100
                  ? t(
                      "No errors in this split. Check for overlap with training images and evaluate a harder held-out set.",
                    )
                  : horizontal === vertical
                    ? t(
                        "Both directions have the same error count. Look for another pattern, such as stripe position.",
                      )
                    : t(
                        "Inspect errors in the weaker direction. Try one change, then compare both directions on the same validation set.",
                      )}
            </p>
          </>
        ) : (
          <p className="muted">{t("Enter two whole numbers from 0 to 50.")}</p>
        )}
      </div>
    </details>
  );
}
