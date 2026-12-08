"use client";

import Link from "next/link";
import { useState } from "react";
import { msg, useI18n } from "@/lib/i18n";
import { downloadFile } from "@/lib/download-file";
import { dataAnalyticsCourse } from "@/modules/learning/course-lessons";
import {
  duplicateTaxiZone,
  taxiJoinChecks,
  taxiJoinFixture,
  taxiJoinReference,
} from "@/modules/learning/taxi-join-fixture";
import { PageHeading } from "../ui/page-heading";
import { PracticeRelatedRoles } from "./practice-related-roles";

type Check = keyof typeof taxiJoinChecks;
const labels = {
  before_join: msg("Pickup rows before the join"),
  after_join: msg("Pickup rows after the join"),
  unmatched_id: msg("Pickup rows without a matching zone"),
  unknown_borough: msg("Matched pickup rows with an unknown borough"),
  duplicate_after_join: msg("Joined rows after duplicating zone 3"),
} satisfies Record<Check, string>;
const checks = Object.keys(labels) as Check[];

export function SqlJoinPractice() {
  const { t, fmt } = useI18n();
  const [answers, setAnswers] = useState<Partial<Record<Check, string>>>({});
  const [review, setReview] = useState(false);
  const complete = checks.every((key) => /^\d+$/.test(answers[key] ?? ""));
  const correct = checks.filter((key) => Number(answers[key]) === taxiJoinChecks[key]).length;

  return (
    <div className="learning-workspace">
      <PageHeading
        eyebrow={t("Learning path")}
        title={t("Practice validating a SQL join")}
        description={t(
          "Use fictional taxi pickups to test a join before building your Data Analyst work sample.",
        )}
        action={
          <Link className="button secondary" href="/courses/">
            {t("Course resources")}
          </Link>
        }
      />
      <section className="panel learning-sql-practice" aria-label={t("SQL join worksheet")}>
        <p>
          <a
            className="text-link"
            href={`https://www.deeplearning.ai${dataAnalyticsCourse.path}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            {dataAnalyticsCourse.title}
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </a>{" "}
          · {t("Course 4, Module 4 · Preprocessing, validation, and joins with SQL")}
        </p>
        <p>
          {t(
            "Open the starter in a fresh DuckDB session. Use a LEFT JOIN from pickups to zones. Count unmatched IDs separately from rows that join successfully but have an unknown borough.",
          )}
        </p>
        <button
          className="button secondary"
          type="button"
          onClick={() =>
            downloadFile(
              "rolefoundry-taxi-join-fixture.sql",
              taxiJoinFixture,
              "text/plain;charset=utf-8",
            )
          }
        >
          {t("Download fictional DuckDB dataset")}
        </button>
        <pre>
          <code>.read rolefoundry-taxi-join-fixture.sql</code>
        </pre>
        <p>{t("For the last check, run this statement once and repeat the audit.")}</p>
        <pre>
          <code>{duplicateTaxiZone}</code>
        </pre>
        <div className="learning-sql-checks">
          {checks.map((key) => (
            <label key={key}>
              {t(labels[key])}
              <input
                className="text-input"
                type="text"
                inputMode="numeric"
                maxLength={8}
                value={answers[key] ?? ""}
                onChange={(event) => {
                  const value = event.currentTarget.value.normalize("NFKC");
                  setAnswers((previous) => ({ ...previous, [key]: value }));
                  setReview(false);
                }}
              />
              {review && (
                <span>{t("Expected: {count}", { count: fmt.number(taxiJoinChecks[key]) })}</span>
              )}
            </label>
          ))}
        </div>
        <button
          className="button primary"
          type="button"
          disabled={!complete}
          onClick={() => setReview(true)}
        >
          {t("Check SQL results")}
        </button>
        <p role="status">
          {review &&
            t("{correct} of {total} SQL counts match.", {
              correct: fmt.number(correct),
              total: fmt.number(checks.length),
            })}
        </p>
        <details>
          <summary>{t("Show the reference query")}</summary>
          <pre>
            <code>{taxiJoinReference}</code>
          </pre>
        </details>
        <p>
          {t(
            "In your portfolio report, include the counts before and after the join. Explain why an unmatched ID and an unknown borough are different, and how you would handle a duplicated key.",
          )}
        </p>
      </section>
      <PracticeRelatedRoles skill="sql" />
    </div>
  );
}
