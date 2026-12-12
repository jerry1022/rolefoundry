"use client";

import Link from "next/link";
import { useState } from "react";
import { msg, useI18n } from "@/lib/i18n";
import { downloadFile } from "@/lib/download-file";
import { dataAnalyticsCourse } from "@/modules/learning/course-lessons";
import {
  boroughs,
  pickupZones,
  duplicateTaxiZone,
  taxiJoinChecks,
  taxiJoinFixture,
  taxiJoinReference,
} from "@/modules/learning/taxi-join-fixture";
import styles from "./data-audit.module.css";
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
  const { t } = useI18n();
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
      <SqlJoinWorksheet />
      <PracticeRelatedRoles skill="sql" />
    </div>
  );
}

export function SqlJoinWorksheet({ embedded = false }: { embedded?: boolean }) {
  const { t, fmt } = useI18n();
  const [answers, setAnswers] = useState<Partial<Record<Check, string>>>({});
  const [review, setReview] = useState(false);
  const complete = checks.every((key) => /^\d+$/.test(answers[key] ?? ""));
  const correct = checks.filter((key) => Number(answers[key]) === taxiJoinChecks[key]).length;

  return (
    <section
      className={`${embedded ? "" : "panel"} learning-sql-practice ${styles.audit}`}
      aria-label={t("SQL join worksheet")}
    >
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
          "Join pickups to zones with a LEFT JOIN. Use the fictional tables below or run the SQL file. Count missing zones separately from matched zones labeled Unknown.",
        )}
      </p>
      <div className={styles.inputs}>
        <table>
          <caption>fixture_pickups</caption>
          <thead>
            <tr>
              <th scope="col">trip_id</th>
              <th scope="col">pickup_zone_id</th>
            </tr>
          </thead>
          <tbody>
            {pickupZones.map((zone, i) => (
              <tr key={i}>
                <th scope="row">{i + 1}</th>
                <td>{zone ?? "NULL"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <table>
          <caption>fixture_zones</caption>
          <thead>
            <tr>
              <th scope="col">zone_id</th>
              <th scope="col">borough</th>
            </tr>
          </thead>
          <tbody>
            {boroughs.map(([id, name]) => (
              <tr key={id}>
                <th scope="row">{id}</th>
                <td>{name}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <details>
        <summary>{t("Run the exercise in DuckDB")}</summary>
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
      </details>
      <p>{t("For the last count only, add a second copy of zone 3 and repeat the join.")}</p>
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
      {review && (
        <div className={styles.result}>
          <p>
            {t("Trips 4 and 5 have no match. Trip 3 matches zone 7, whose borough is Unknown.")}
          </p>
          <p>
            {t(
              "Trips 1 and 2 each match two rows after the change. The extra two rows would inflate a trip count. Check that zone IDs are unique before reporting totals.",
            )}
          </p>
          <button
            type="button"
            className="text-link"
            onClick={() => {
              setAnswers({});
              setReview(false);
            }}
          >
            {t("Start over")}
          </button>
        </div>
      )}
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
  );
}
