"use client";

import { useEffect, useRef, useState } from "react";
import { downloadFile } from "@/lib/download-file";
import { vllmBenchmarkRunner } from "@/lib/vllm-benchmark-runner";
import { msg, useI18n } from "@/lib/i18n";
import {
  type VllmRun,
  meetsVllmLimits,
  parseVllmRun,
  vllmResultMaxBytes,
} from "@/modules/learning/vllm-benchmark";

const labels = { baseline: msg("Baseline run"), candidate: msg("Candidate run") };
type RunKind = keyof typeof labels;
type Result = { state: "reading" | "invalid" } | { state: "ready"; metrics: VllmRun };
const kinds = ["baseline", "candidate"] as const;
const title = msg("Compare your vLLM benchmark files");

export function VllmLocalBenchmarkComparison({
  limits,
  limitsLabel,
  renderDraft,
}: {
  limits: { latency: number; quality: number };
  limitsLabel: string;
  renderDraft: (evidence: string) => React.ReactNode;
}) {
  const { t, fmt, locale } = useI18n();
  const [ready, setReady] = useState(false);
  const [results, setResults] = useState<Partial<Record<RunKind, Result>>>({});
  const [quality, setQuality] = useState({ baseline: "", candidate: "" });
  const generation = useRef({ baseline: 0, candidate: 0 });

  useEffect(() => setReady(true), []);

  async function load(kind: RunKind, file: File) {
    const stamp = ++generation.current[kind];
    setResults((current) => ({ ...current, [kind]: { state: "reading" } }));
    setQuality((current) => ({ ...current, [kind]: "" }));
    let result: Result = { state: "invalid" };
    try {
      if (file.size <= vllmResultMaxBytes) {
        const metrics = parseVllmRun(await file.text());
        if (metrics) result = { state: "ready", metrics };
      }
    } catch {
      // Malformed files cannot supply evidence.
    }
    if (generation.current[kind] === stamp)
      setResults((current) => ({ ...current, [kind]: result }));
  }

  const comparison = kinds.flatMap((kind) => {
    const result = results[kind];
    const value = Number(quality[kind]);
    if (
      result?.state !== "ready" ||
      !quality[kind] ||
      !Number.isFinite(value) ||
      value < 0 ||
      value > 100
    )
      return [];
    return [{ kind, metrics: result.metrics, latency: result.metrics.p95_ttft_ms, quality: value }];
  });
  const winner = comparison
    .filter((row) => meetsVllmLimits(row, limits))
    .sort((a, b) => b.metrics.output_throughput - a.metrics.output_throughput)[0];
  const decision = winner
    ? t("Best fit for these limits: {configuration}", { configuration: t(labels[winner.kind]) })
    : t("No configuration meets both limits.");
  const metricsSummary = (metrics: VllmRun) =>
    t(
      "First-token p95 {latency} ms · Output {throughput} tokens/s · Completed {completed} · Failed {failed}",
      {
        latency: fmt.number(metrics.p95_ttft_ms),
        throughput: fmt.number(metrics.output_throughput),
        completed: fmt.number(metrics.completed),
        failed: metrics.failed === undefined ? "—" : fmt.number(metrics.failed),
      },
    );
  const complete = comparison.length === kinds.length;
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 3 });
  const evidence = [
    t("Self-reported vLLM benchmark comparison"),
    limitsLabel,
    decision,
    ...comparison.map(
      ({ kind, metrics, quality }) =>
        `${t(labels[kind])} · ${metricsSummary(metrics)} · ${t("Quality checks passed: {quality}", { quality: percent.format(quality / 100) })}`,
    ),
    t("Check failed requests and comparability before releasing a configuration."),
  ].join("\n");

  return (
    <details className="panel section-block" aria-label={t(title)}>
      <summary>
        <strong>{t(title)}</strong>
      </summary>
      <p>
        {t(
          "Save one summary JSON file per run. Keep the same workload and score both runs with the same quality checks. Files stay in this tab.",
        )}
      </p>
      <p>
        <code>--save-result --percentile-metrics ttft --metric-percentiles 95</code>
      </p>
      <details className="learning-rag-checkpoint">
        <summary>{t("Run a repeatable local benchmark")}</summary>
        <p>
          {t(
            "Start your own vLLM server first. Run the same workload against each configuration, one at a time. The script saves two separate summaries if you run it once per configuration.",
          )}
        </p>
        <button
          type="button"
          className="button secondary"
          onClick={() =>
            downloadFile(
              "rolefoundry-vllm-benchmark.sh",
              vllmBenchmarkRunner,
              "text/plain;charset=utf-8",
            )
          }
        >
          {t("Download local benchmark script (.sh)")}
        </button>
        <ul className="detail-list">
          <li>
            <code>bash rolefoundry-vllm-benchmark.sh baseline 8000 MODEL_NAME</code>
          </li>
          <li>
            <code>bash rolefoundry-vllm-benchmark.sh candidate 8000 MODEL_NAME</code>
          </li>
        </ul>
        <p>
          {t(
            "Replace MODEL_NAME with your served model name and adjust the port if needed. If you use aliases or different model variants, pass the same tokenizer ID as the fourth argument to both runs. Use a separate labeled dataset for quality checks.",
          )}
        </p>
      </details>
      <p>{limitsLabel}</p>
      {kinds.map((kind) => {
        const result = results[kind];
        const value = Number(quality[kind]);
        const invalidQuality =
          !!quality[kind] && (!Number.isFinite(value) || value < 0 || value > 100);
        return (
          <fieldset key={kind} className="profile-form-fields">
            <legend>{t(labels[kind])}</legend>
            <label className="profile-field">
              {t("Benchmark result (JSON)")}
              <input
                type="file"
                accept=".json,application/json"
                disabled={!ready}
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  if (file) void load(kind, file);
                }}
              />
            </label>
            {result?.state === "reading" && <p role="status">{t("Reading benchmark results…")}</p>}
            {result?.state === "invalid" && (
              <p role="alert">
                {t("Choose a vLLM summary JSON file with first-token p95 and output throughput.")}
              </p>
            )}
            {result?.state === "ready" && (
              <>
                <p>{metricsSummary(result.metrics)}</p>
                <label className="profile-field">
                  {t("Quality checks passed (%)")}
                  <input
                    className="text-input"
                    type="number"
                    min="0"
                    max="100"
                    step="any"
                    aria-invalid={invalidQuality || undefined}
                    value={quality[kind]}
                    onChange={(event) => {
                      const value = event.currentTarget.value;
                      setQuality((current) => ({ ...current, [kind]: value }));
                    }}
                  />
                </label>
                {invalidQuality && <p role="alert">{t("Enter a percentage from 0 to 100.")}</p>}
              </>
            )}
          </fieldset>
        );
      })}
      {complete && (
        <>
          <p role="status">
            <strong>{decision}</strong>
          </p>
          <p>{t("Check failed requests and comparability before releasing a configuration.")}</p>
          {renderDraft(evidence)}
        </>
      )}
    </details>
  );
}
