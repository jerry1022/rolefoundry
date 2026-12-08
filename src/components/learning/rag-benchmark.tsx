"use client";

import { GuardedLink as Link } from "../ui/navigation-guard";
import { useId, useState } from "react";
import { msg, useI18n } from "@/lib/i18n";
import { downloadFile } from "@/lib/download-file";
import { courseLessons } from "@/modules/learning/course-lessons";
import {
  ragOutcomes,
  normalizeRagWorkshopNote,
  ragCheckpointNoteMaxLength,
  serializeRagCheckpoint,
  summarizeRagBenchmark,
  type RagOutcome,
  type RagResult,
  type RagResults,
} from "@/modules/learning/rag-benchmark";
import { stageWorkshopPortfolioDraft } from "@/lib/workshop-portfolio-transfer";
import { serializeWarmupDraft, type PortableWarmup } from "@/modules/outcomes/portable-warmup";
import { workshopPortfolioRoutes } from "@/modules/outcomes/work-sample-portfolio";

import { RagBenchmarkCheckpoint } from "./rag-benchmark-checkpoint";
import { RagInterviewRehearsal } from "./rag-interview-rehearsal";

const outcomes = {
  supported: msg("Supported answer"),
  unsupported: msg("Unsupported answer"),
  abstained: msg("Abstained"),
} satisfies Record<RagOutcome, string>;
const versions = {
  baseline: msg("Baseline"),
  reranked: msg("Reranked"),
};

const readmeLabels = {
  title: msg("RAG reranking benchmark"),
  setup: msg("What changed between the runs?"),
  next: msg("What failed or remains uncertain? What will you test next?"),
  outcome: msg("Paired benchmark results"),
};

function markdownNote(value: string) {
  return value
    .split("\n")
    .map((line) => "> " + line.replace(/[\\`*_\[\]<>#|~&]/g, "\\$&"))
    .join("\n");
}

export function RagBenchmark() {
  const id = useId();
  const { t, fmt, locale } = useI18n();
  const [results, setResults] = useState<RagResults>({});
  const [setupNote, setSetupNote] = useState("");
  const [nextNote, setNextNote] = useState("");
  const setupDraft = normalizeRagWorkshopNote(setupNote);
  const nextDraft = normalizeRagWorkshopNote(nextNote);
  const { cases, paired, baselinePassed, rerankedPassed, regressions } =
    summarizeRagBenchmark(results);
  const hasNotes = Boolean(setupDraft || nextDraft);
  const hasAuthoredEvidence = Boolean(paired && setupDraft && nextDraft);
  const caseLabel = (number: number) => t("Question {number}", { number: fmt.number(number) });
  const outcomeLabel = (outcome?: RagOutcome) => (outcome ? t(outcomes[outcome]) : "—");
  const pairedLabel = t("{paired} of {count} questions scored in both versions", {
    paired: fmt.number(paired),
    count: fmt.number(cases.length),
  });
  const comparison = t(
    "Baseline passed {baseline} of {paired}. Reranked passed {reranked} of {paired}. Regressions: {regressions}.",
    {
      baseline: fmt.number(baselinePassed),
      paired: fmt.number(paired),
      reranked: fmt.number(rerankedPassed),
      regressions: fmt.number(regressions),
    },
  );

  function update(number: number, version: keyof RagResult, value: string) {
    const outcome = ragOutcomes.find((option) => option === value);
    setResults((previous) => ({
      ...previous,
      [number]: { ...previous[number], [version]: outcome },
    }));
  }

  function caseLines({ id: number, expected, baseline, reranked }: (typeof cases)[number]) {
    return [
      caseLabel(number),
      `${t("Expected outcome")} · ${outcomeLabel(expected)}`,
      `${t(versions.baseline)} · ${outcomeLabel(baseline)}`,
      `${t(versions.reranked)} · ${outcomeLabel(reranked)}`,
      "",
    ];
  }

  function downloadResults() {
    const text = [
      t("RAG benchmark worksheet"),
      pairedLabel,
      ...(paired ? [comparison] : []),
      "",
      ...cases.flatMap(caseLines),
    ];
    downloadFile("rolefoundry-rag-benchmark.txt", text.join("\n"), "text/plain;charset=utf-8");
  }

  function downloadReadme() {
    const table = cases
      .filter(({ baseline, reranked }) => baseline && reranked)
      .map(
        ({ id, expected, baseline, reranked }) =>
          `| ${caseLabel(id)} | ${outcomeLabel(expected)} | ${outcomeLabel(baseline)} | ${outcomeLabel(reranked)} |`,
      );
    const lessonUrl = new URL(
      courseLessons["advanced-rag-pipeline"].path,
      "https://www.deeplearning.ai",
    ).href;
    const markdown = [
      `# ${t(readmeLabels.title)}`,
      "",
      t("Self-recorded practice ratings for a RAG benchmark."),
      "",
      `## ${t(readmeLabels.setup)}`,
      "",
      markdownNote(setupDraft),
      "",
      `## ${t(readmeLabels.outcome)}`,
      "",
      pairedLabel,
      comparison,
      "",
      `| ${t("Benchmark question")} | ${t("Expected outcome")} | ${t(versions.baseline)} | ${t(versions.reranked)} |`,
      "| --- | --- | --- | --- |",
      ...table,
      "",
      `## ${t(readmeLabels.next)}`,
      "",
      markdownNote(nextDraft),
      "",
      `[DeepLearning.AI · Building and Evaluating Advanced RAG](${lessonUrl})`,
      "",
    ].join("\n");
    downloadFile("README.md", markdown, "text/markdown;charset=utf-8");
  }

  function portfolioDraft(): PortableWarmup {
    const evidence = [
      pairedLabel,
      comparison,
      "",
      ...cases.filter(({ baseline, reranked }) => baseline && reranked).flatMap(caseLines),
    ]
      .join("\n")
      .trimEnd();
    return {
      format: "rolefoundry-interview-warmup",
      version: 1,
      locale,
      role: null,
      question: t("How did reranking affect the answers, and what would you test next?"),
      fields: {
        context: t("Self-recorded practice ratings for a RAG benchmark."),
        action: setupDraft,
        evidence,
        next: nextDraft,
      },
      checked: [],
    };
  }

  return (
    <details className="learning-rag-benchmark">
      <summary>{t("RAG benchmark worksheet")}</summary>
      <p>
        {t(
          "Score the same six questions in both versions. The first five need a supported answer. The last should abstain because the documents do not answer it.",
        )}
      </p>
      <p className="muted">
        {t(
          "Only questions scored in both versions count in the comparison. Download a checkpoint to resume later.",
        )}
      </p>
      <ol>
        {cases.map(({ id: number, baseline, reranked }) => {
          const label = `${id}-question-${number}`;
          return (
            <li key={number} aria-labelledby={label}>
              <h5 id={label}>{caseLabel(number)}</h5>
              <div className="learning-rag-benchmark-inputs">
                {(["baseline", "reranked"] as const).map((version) => (
                  <label key={version}>
                    <span id={`${label}-${version}`}>{t(versions[version])}</span>
                    <select
                      className="text-input"
                      value={(version === "baseline" ? baseline : reranked) ?? ""}
                      aria-labelledby={`${label} ${label}-${version}`}
                      onChange={(event) => update(number, version, event.target.value)}
                    >
                      <option value="">{t("Choose outcome")}</option>
                      {ragOutcomes.map((outcome) => (
                        <option key={outcome} value={outcome}>
                          {outcomeLabel(outcome)}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </li>
          );
        })}
      </ol>
      <div role="status">
        <p>{pairedLabel}</p>
        {paired > 0 && <p>{comparison}</p>}
      </div>
      <div className="learning-actions">
        <button className="button secondary" type="button" onClick={downloadResults}>
          {t("Download benchmark results")}
        </button>
        <button
          className="button secondary"
          type="button"
          disabled={!paired}
          onClick={() =>
            downloadFile(
              "rolefoundry-rag-portfolio-draft.json",
              serializeWarmupDraft(portfolioDraft()),
              "application/json;charset=utf-8",
            )
          }
        >
          {t("Download portfolio draft (JSON)")}
        </button>
        {paired > 0 && process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" && (
          <Link
            className="button secondary"
            href={workshopPortfolioRoutes["rag-benchmark"].href}
            onNavigate={() => stageWorkshopPortfolioDraft("rag-benchmark", portfolioDraft())}
            prefetch={false}
          >
            {t("Prepare portfolio draft")}
          </Link>
        )}
      </div>
      <details className="learning-rag-readme">
        <summary>{t("Prepare a GitHub README")}</summary>
        <p>
          {t(
            "Record your setup and a limitation from your own run. The README includes only questions scored in both versions. Your notes also go into the portfolio draft and speaking notes.",
          )}
        </p>
        <label>
          {t(readmeLabels.setup)}
          <textarea
            className="text-input"
            rows={3}
            maxLength={ragCheckpointNoteMaxLength}
            value={setupNote}
            onChange={(event) => setSetupNote(event.target.value)}
          />
        </label>
        <label>
          {t(readmeLabels.next)}
          <textarea
            className="text-input"
            rows={3}
            maxLength={ragCheckpointNoteMaxLength}
            value={nextNote}
            onChange={(event) => setNextNote(event.target.value)}
          />
        </label>
        <button
          className="button secondary"
          type="button"
          disabled={!hasAuthoredEvidence}
          onClick={downloadReadme}
        >
          {t("Download GitHub README (.md)")}
        </button>
      </details>
      {hasAuthoredEvidence && (
        <RagInterviewRehearsal
          setup={setupDraft}
          coverage={pairedLabel}
          comparison={comparison}
          next={nextDraft}
        />
      )}
      <RagBenchmarkCheckpoint
        hasRatings={cases.some(({ baseline, reranked }) => baseline || reranked)}
        hasNotes={hasNotes}
        onApply={({ results: checkpointResults, notes }) => {
          setResults(checkpointResults);
          if (notes) {
            setSetupNote(notes.setup);
            setNextNote(notes.next);
          }
        }}
        onDownload={() =>
          downloadFile(
            "rolefoundry-rag-checkpoint.json",
            serializeRagCheckpoint(
              results,
              hasNotes ? { setup: setupDraft, next: nextDraft } : undefined,
            ),
            "application/json;charset=utf-8",
          )
        }
      />
      {paired > 0 && process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" && (
        <p className="muted">
          {t(
            "Review your ratings in the evidence form and add what you did before saving. You can also import the JSON download.",
          )}
        </p>
      )}
    </details>
  );
}
