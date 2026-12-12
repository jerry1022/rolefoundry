"use client";
import { usePracticeReturnHash } from "../ui/use-practice-return-hash";
import { warmupPracticeReturnHref } from "@/modules/interview/practice-portfolio";

import { useState } from "react";
import { downloadFile } from "@/lib/download-file";
import { msg, useI18n } from "@/lib/i18n";
import { stageWorkshopPortfolioDraft } from "@/lib/workshop-portfolio-transfer";
import { querySchema } from "@/modules/jobs/model";
import { jobSearchHref } from "@/modules/jobs/search-link";
import { serializeWarmupDraft, type PortableWarmup } from "@/modules/outcomes/portable-warmup";
import { workshopPortfolioRoutes } from "@/modules/outcomes/work-sample-portfolio";
import { courseLessons } from "@/modules/learning/course-lessons";
import { meetsVllmLimits } from "@/modules/learning/vllm-benchmark";
import { VllmLocalBenchmarkComparison } from "./vllm-local-benchmark-comparison";
import { GuardedLink as Link } from "../ui/navigation-guard";
import { PageHeading } from "../ui/page-heading";
import { TableScroll } from "../ui/table-scroll";
import { PracticeRoleRequirement } from "./practice-role-requirement";

const course = {
  title: "Fast & Efficient LLM Inference with vLLM",
  lesson: courseLessons["inference-benchmark"].title,
};
const workloads = [
  { id: "chat", title: msg("Interactive chat"), latency: 450, quality: 95 },
  { id: "batch", title: msg("Batch processing"), latency: 900, quality: 95 },
  { id: "quality", title: msg("Strict quality target"), latency: 900, quality: 99 },
];
const configurations = [
  { label: msg("Baseline"), latency: 390, throughput: 95, quality: 98 },
  { label: msg("Larger batches"), latency: 560, throughput: 180, quality: 98 },
  { label: msg("Aggressive quantization"), latency: 320, throughput: 220, quality: 92 },
];
const dataLabel = msg("Fictional inference benchmark");
const latencyLabel = msg("p95 time to first token (ms)");
const throughputLabel = msg("Output tokens per second");
const qualityLabel = msg("Quality checks passed (%)");
const experiment = msg(
  "For your own benchmark, hold the prompts, hardware, and output limits fixed. Change one setting, repeat the run, and record the quality check that would block release.",
);
const prompt = msg(
  "Which configuration would you ship for this workload, and how would you validate that choice on real traffic?",
);

export function VllmBenchmarkPractice() {
  const returnToPractice = warmupPracticeReturnHref(usePracticeReturnHash());
  const { t, fmt, locale } = useI18n();
  const catalogEnabled = process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true";
  const [workloadId, setWorkloadId] = useState(workloads[0].id);
  const workload = workloads.find(({ id }) => id === workloadId) ?? workloads[0];
  const meetsLimits = (row: (typeof configurations)[number]) => meetsVllmLimits(row, workload);
  const recommendation = configurations
    .filter(meetsLimits)
    .sort((a, b) => b.throughput - a.throughput)[0];
  const limits = t("First-token p95 ≤ {latency} ms · Quality ≥ {quality}", {
    latency: fmt.number(workload.latency),
    quality: fmt.percent(workload.quality),
  });
  const decision = recommendation
    ? t("Best fit for these limits: {configuration}", { configuration: t(recommendation.label) })
    : t("No configuration meets both limits.");
  const columns = [
    t("Serving configuration"),
    t(latencyLabel),
    t(throughputLabel),
    t(qualityLabel),
  ];

  const exampleEvidence = [
    t(dataLabel),
    t(workload.title),
    limits,
    decision,
    "",
    columns.join(" | "),
    ...configurations.map(({ label, latency, throughput, quality }) =>
      [t(label), fmt.number(latency), fmt.number(throughput), fmt.number(quality)].join(" | "),
    ),
  ].join("\n");
  function portfolioDraft(evidence: string): PortableWarmup {
    return {
      format: "rolefoundry-interview-warmup",
      version: 2,
      course,
      locale,
      role: null,
      question: t(prompt),
      fields: { context: "", action: "", evidence, next: t(experiment) },
      checked: [],
    };
  }

  function draftActions(evidence: string) {
    return (
      <div className="learning-actions">
        <button
          type="button"
          className="button secondary"
          onClick={() =>
            downloadFile(
              "rolefoundry-vllm-benchmark-draft.json",
              serializeWarmupDraft(portfolioDraft(evidence)),
              "application/json;charset=utf-8",
            )
          }
        >
          {t("Download portfolio draft (JSON)")}
        </button>
        {process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" && (
          <Link
            className="button secondary"
            href={workshopPortfolioRoutes["vllm-benchmark"].href}
            onNavigate={() =>
              stageWorkshopPortfolioDraft("vllm-benchmark", portfolioDraft(evidence))
            }
            prefetch={false}
          >
            {t("Prepare portfolio draft")}
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="learning-workspace">
      <PageHeading
        eyebrow={t("Learning path")}
        title={t("Compare LLM inference configurations")}
        description={t(
          "Choose a workload and compare fictional serving results. Select the highest throughput that meets both the latency and quality limits.",
        )}
        action={
          catalogEnabled ? (
            <Link
              className="button secondary"
              href={returnToPractice ?? "/courses/"}
              prefetch={false}
            >
              {returnToPractice ? t("Back to interview practice task") : t("Course resources")}
            </Link>
          ) : undefined
        }
      />
      <section className="panel learning-agent-practice" aria-label={t(dataLabel)}>
        <p>
          <a
            className="text-link"
            href="https://www.deeplearning.ai/courses/fast-and-efficient-llm-inference-with-vllm/"
            target="_blank"
            rel="noopener noreferrer"
          >
            <span lang="en">{course.title}</span>
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </a>
          {" · "}
          <span lang="en">{course.lesson}</span>
        </p>
        <label className="profile-field">
          {t("Target workload")}
          <select
            className="text-input"
            value={workloadId}
            onChange={(event) => setWorkloadId(event.currentTarget.value)}
          >
            {workloads.map(({ id, title }) => (
              <option value={id} key={id}>
                {t(title)}
              </option>
            ))}
          </select>
        </label>
        <TableScroll label={t("Serving configuration")}>
          <table>
            <caption className="sr-only">{t(dataLabel)}</caption>
            <thead>
              <tr>
                {columns.map((label) => (
                  <th key={label} scope="col">
                    {label}
                  </th>
                ))}
                <th scope="col">{t("Meets both limits")}</th>
              </tr>
            </thead>
            <tbody>
              {configurations.map((row) => (
                <tr key={row.label}>
                  <th scope="row">{t(row.label)}</th>
                  <td>{fmt.number(row.latency)}</td>
                  <td>{fmt.number(row.throughput)}</td>
                  <td>{fmt.number(row.quality)}</td>
                  <td>{meetsLimits(row) ? t("Yes") : t("No")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        <div role="status">
          <p>{limits}</p>
          <p>
            <strong>{decision}</strong>
          </p>
        </div>
        <p>{t(experiment)}</p>
        {draftActions(exampleEvidence)}
      </section>
      <VllmLocalBenchmarkComparison
        limits={workload}
        limitsLabel={limits}
        renderDraft={draftActions}
      />
      {catalogEnabled && (
        <>
          <PracticeRoleRequirement topic="vllm" />
          <p>
            <Link
              className="text-link"
              href={jobSearchHref(querySchema.parse({ q: "vLLM", freshness: "recent-validation" }))}
              prefetch={false}
            >
              {t("Find recent roles mentioning vLLM")}
            </Link>
          </p>
        </>
      )}
    </div>
  );
}
