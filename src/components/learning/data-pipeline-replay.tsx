"use client";

import Link from "next/link";
import { useState } from "react";
import { downloadFile } from "@/lib/download-file";
import { msg, useI18n } from "@/lib/i18n";
import {
  replayResults,
  replayStrategies,
  replayTotals,
  replayWarmupSearch,
} from "@/lib/pipeline-replay-work";
import {
  existingOrders,
  pipelineReplaySql,
  replayEvents,
  type ReplayStrategy,
} from "@/modules/learning/pipeline-replay";
import { PracticeRoleRequirement } from "./practice-role-requirement";
import { PracticeRelatedRoles } from "./practice-related-roles";
import { PageHeading } from "../ui/page-heading";

export function DataPipelineReplay() {
  const { t, fmt } = useI18n();
  const [strategy, setStrategy] = useState<ReplayStrategy | null>(null);
  const result = replayStrategies.find(({ id }) => id === strategy);
  const rows = result ? replayResults(result.id) : null;
  const totals = rows ? replayTotals(rows, t, fmt.number) : [];
  const warmupParams = result ? replayWarmupSearch(result.id) : undefined;

  return (
    <div className="learning-workspace">
      <PageHeading
        eyebrow={t("Learning path")}
        title={t("Practice replaying a data pipeline")}
        description={t(
          "Replay a fictional order batch and see what happens when events arrive twice or out of order.",
        )}
        action={
          <Link className="button secondary" href="/courses/">
            {t("Course resources")}
          </Link>
        }
      />
      <section
        className="panel learning-agent-practice"
        aria-label={t("Data pipeline replay worksheet")}
      >
        <p>
          <a
            className="text-link"
            href="https://www.deeplearning.ai/specializations/data-engineering"
            target="_blank"
            rel="noopener noreferrer"
          >
            <span lang="en">Data Engineering</span>
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </a>
        </p>
        <p>
          {t(
            "The destination starts with two orders. Order IDs stay fixed and higher versions are newer. Repeated events with the same version carry identical values.",
          )}
        </p>
        <details>
          <summary>{t("Inspect the starting rows and incoming events")}</summary>
          <h2>{t("Starting orders")}</h2>
          <ul>
            {existingOrders.map((order) => (
              <li key={order.id}>{t("{id} · v{version} · {units} units", order)}</li>
            ))}
          </ul>
          <h2>{t("Batch in arrival order")}</h2>
          <ol>
            {replayEvents.map((order, index) => (
              <li key={index}>{t("{id} · v{version} · {units} units", order)}</li>
            ))}
          </ol>
        </details>
        <fieldset>
          <legend>{t("Choose how to load the batch")}</legend>
          {replayStrategies.map(({ id, label }) => (
            <label key={id}>
              <input
                type="radio"
                name="pipeline-replay-strategy"
                checked={strategy === id}
                onChange={() => setStrategy(id)}
              />{" "}
              {t(label)}
            </label>
          ))}
        </fieldset>
        <div role="status">
          {result && (
            <>
              {totals.map((total) => (
                <p key={total}>{total}</p>
              ))}
              <p>{t(result.outcome)}</p>
            </>
          )}
        </div>
        {rows && (
          <details>
            <summary>{t("Inspect the final rows")}</summary>
            <ul>
              {rows.retried.map((order, index) => (
                <li key={index}>{t("{id} · v{version} · {units} units", order)}</li>
              ))}
            </ul>
          </details>
        )}
        <div className="learning-actions">
          <button
            className="button secondary"
            type="button"
            onClick={() =>
              downloadFile(
                "rolefoundry-pipeline-replay.sql",
                pipelineReplaySql(),
                "text/plain;charset=utf-8",
              )
            }
          >
            {t("Download runnable SQLite example")}
          </button>
          {warmupParams && (
            <Link className="button secondary" href={`/warmup/?${warmupParams}`} prefetch={false}>
              {t("Rehearse this replay result")}
            </Link>
          )}
        </div>
        <p>
          {t(
            "In an interview, explain why a stable row count can hide stale data, and how you would test both the replay and the final values.",
          )}
        </p>
      </section>
      <PracticeRoleRequirement topic="data-engineering" warmupParams={warmupParams} />
      <PracticeRelatedRoles
        skill="sql"
        warmupParams={warmupParams}
        topicalSearch={{
          topic: "data-pipelines",
          requirementTopic: "data-engineering",
          label: msg("Find recent roles mentioning data pipelines"),
        }}
      />
    </div>
  );
}
