import { useState } from "react";
import { Download } from "lucide-react";
import type { useI18n } from "@/lib/i18n";
import { retryRows, originalTrace, fixedTrace } from "@/modules/learning/python-retries";
import styles from "./interview-challenge.module.css";

export function PythonRetryTrace({ t }: { t: ReturnType<typeof useI18n>["t"] }) {
  const [step, setStep] = useState(retryRows.length - 1);
  return (
    <section className={styles.trace} aria-labelledby="retry-title">
      <h2 id="retry-title">{t("Compare the two checks")}</h2>
      <div role="group" aria-label={t("Rows processed")}>
        {retryRows.map(([key, value], i) => (
          <button key={i} type="button" aria-pressed={step === i} onClick={() => setStep(i)}>
            {i + 1} · {key}={value}
          </button>
        ))}
      </div>
      <table aria-live="polite" aria-atomic="true">
        <thead>
          <tr>
            <td />
            <th scope="col">A</th>
            <th scope="col">B</th>
            <th scope="col">{t("Total")}</th>
          </tr>
        </thead>
        <tbody>
          {[originalTrace[step], fixedTrace[step]].map((row, i) => (
            <tr key={i}>
              <th scope="row">{i === 0 ? t("Original code") : t("Fixed")}</th>
              <td>{row.A}</td>
              <td>{row.B ?? "—"}</td>
              <td>
                <strong>{row.total}</strong>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <a
        className="text-link"
        download
        href={
          (process.env.NEXT_PUBLIC_BASE_PATH ?? "") + "/resources/rolefoundry-python-retries.py"
        }
      >
        <Download size={16} aria-hidden="true" />
        {t("Download the Python example and tests")}
      </a>
    </section>
  );
}
