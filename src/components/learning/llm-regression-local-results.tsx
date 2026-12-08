"use client";

import { useRef, useState } from "react";
import { downloadFile } from "@/lib/download-file";
import { useI18n } from "@/lib/i18n";
import {
  llmRegressionResultLimit,
  llmRegressionStatus,
  llmRegressionSummary,
  parseLocalLlmRegressionRun,
} from "@/lib/llm-regression-work";

type Run = NonNullable<ReturnType<typeof parseLocalLlmRegressionRun>>;
type ResultState = { status: "empty" | "reading" | "invalid" } | { status: "ready"; run: Run };

export function LlmRegressionLocalResults() {
  const { t, fmt } = useI18n();
  const [state, setState] = useState<ResultState>({ status: "empty" });
  const request = useRef(0);

  async function read(file?: File) {
    const current = ++request.current;
    if (!file) {
      setState({ status: "empty" });
      return;
    }
    setState({ status: "reading" });
    try {
      const run =
        file.size <= llmRegressionResultLimit
          ? parseLocalLlmRegressionRun(await file.text())
          : null;
      if (current === request.current)
        setState(run ? { status: "ready", run } : { status: "invalid" });
    } catch {
      if (current === request.current) setState({ status: "invalid" });
    }
  }

  const run = state.status === "ready" ? state.run : null;
  const summary =
    run && llmRegressionSummary(t, fmt.number, run.results.filter((row) => row.candidate).length);
  const verdict =
    run &&
    (run.release
      ? t("Release gate passed for this local run.")
      : t("Release gate blocked this local run."));
  const title = t("Local LLM regression result");
  const outcome = (row: Run["results"][number]) =>
    t("{check} — Baseline {baseline}; candidate {candidate}.", {
      check: t(row.name),
      baseline: llmRegressionStatus(row.baseline, t),
      candidate: llmRegressionStatus(row.candidate, t),
    });

  return (
    <section className="section-block" aria-label={title}>
      <h3>{title}</h3>
      <p>{t("Save the runner output, then open that result here. The file stays in this tab.")}</p>
      <code>node rolefoundry-llm-regression.mjs candidate.json &gt; results.json</code>
      <label>
        {t("Local regression result file (JSON)")}
        <input
          type="file"
          accept=".json,application/json"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            void read(file);
          }}
        />
      </label>
      {state.status === "reading" && <p role="status">{t("Reading the regression result…")}</p>}
      {state.status === "invalid" && (
        <p role="alert">{t("Choose a valid result from these four release checks.")}</p>
      )}
      {run && (
        <>
          <p role="status">
            {summary} {verdict}
          </p>
          <ul className="detail-list">
            {run.results.map((row) => (
              <li key={row.id}>{outcome(row)}</li>
            ))}
          </ul>
          <button
            className="button secondary"
            type="button"
            onClick={() =>
              downloadFile(
                "rolefoundry-local-llm-regression.txt",
                [title, summary, verdict, ...run.results.map(outcome)].join("\n"),
                "text/plain;charset=utf-8",
              )
            }
          >
            {t("Download local regression notes")}
          </button>
        </>
      )}
    </section>
  );
}
