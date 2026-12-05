"use client";
import Link from "next/link";
import { useMemo } from "react";
import { useI18n } from "@/lib/i18n";
import { PageHeading } from "../ui/page-heading";
import { levelLabels } from "./job-card";
import { EmployerCheckStatus } from "./employer-check-status";
import { ComparisonLearning } from "./comparison-learning";
import { sharedRequiredSkills, type ComparisonEntry } from "@/modules/jobs/comparison";
import "./role-comparison.css";
export function RoleComparison({ entries }: { entries: ComparisonEntry[] | null }) {
  const { t, fmt, locale } = useI18n();
  const learning = useMemo(() => (entries ? sharedRequiredSkills(entries) : null), [entries]);
  return (
    <div className="role-comparison">
      <PageHeading
        eyebrow={t("Discover roles")}
        title={t("Compare before you apply.")}
        description={t(
          "Review source facts side by side. Missing details stay unknown; this is not an eligibility assessment or a ranking.",
        )}
        action={
          <Link className="button secondary" href="/jobs/">
            {t("Back to published roles")}
          </Link>
        }
      />
      <p className="notice">
        {t(
          "Compare salary only in the same currency and pay period. Remote does not establish worldwide eligibility or work authorization.",
        )}
      </p>
      {entries && learning && (
        <ComparisonLearning
          key={entries
            .map((entry) => (entry.state === "available" ? entry.job.versionId : entry.id))
            .join(",")}
          {...learning}
        />
      )}
      {entries && (
        <p className="muted comparison-scroll-hint">
          {t("Swipe or scroll horizontally to compare roles.")}
        </p>
      )}
      {!entries ? (
        <section className="panel">
          <h2>{t("Choose two or three published roles")}</h2>
          <p>{t("Return to the catalog and select roles to compare. No account is needed.")}</p>
        </section>
      ) : (
        <div
          className="role-comparison-grid"
          role="region"
          aria-label={t("Role comparison cards")}
          tabIndex={0}
        >
          {entries.map((entry, i) =>
            entry.state !== "available" ? (
              <article className="panel" key={entry.id}>
                <h2>{t("Selected role {n}", { n: i + 1 })}</h2>
                <p role="status">
                  {entry.state === "unavailable"
                    ? t("This role is no longer publicly available.")
                    : t("This role could not load. Please try again.")}
                </p>
                <Link className="text-link" href={`/roles/${entry.id}/`}>
                  {t("Check this role again")}
                </Link>
              </article>
            ) : (
              <article className="panel" key={entry.id}>
                <small>{entry.job.company}</small>
                <h2 lang="en">
                  <Link href={`/roles/${entry.id}/`}>{entry.job.title}</Link>
                </h2>
                {entry.job.sources.some((s) => s.isDemo) && (
                  <p className="pill">{t("Demonstration listing")}</p>
                )}
                {entry.job.sources.some((s) => s.freshness === "uncertain") && (
                  <p className="pill">{t("Freshness uncertain")}</p>
                )}
                {entry.job.sources.some((source) => !source.isDemo) && (
                  <p className="muted comparison-source-check">
                    {entry.job.lastValidatedAt ? (
                      <time dateTime={entry.job.lastValidatedAt}>
                        {t("Last successful validation: {date}.", {
                          date:
                            new Intl.DateTimeFormat(locale, {
                              year: "numeric",
                              month: "short",
                              day: "numeric",
                              timeZone: "UTC",
                            }).format(Date.parse(entry.job.lastValidatedAt)) + " UTC",
                        })}
                      </time>
                    ) : (
                      t("Last successful validation: Not yet independently validated.")
                    )}
                  </p>
                )}
                {entry.job.sources.some((source) => source.employerCheck) && (
                  <section aria-label={t("Employer posting checks")}>
                    <ul>
                      {entry.job.sources.map(
                        (source) =>
                          source.employerCheck && (
                            <li key={source.url}>
                              {source.name}
                              <EmployerCheckStatus check={source.employerCheck} />
                            </li>
                          ),
                      )}
                    </ul>
                  </section>
                )}
                <dl>
                  <div>
                    <dt>{t("Location")}</dt>
                    <dd>{entry.job.location || t("Location not specified")}</dd>
                  </div>
                  <div>
                    <dt>{t("Workplace")}</dt>
                    <dd>
                      {entry.job.workplace ? t(entry.job.workplace) : t("Workplace not specified")}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("Level")}</dt>
                    <dd>
                      {entry.job.level ? t(levelLabels[entry.job.level]) : t("Level not specified")}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("Salary")}</dt>
                    <dd>
                      {entry.job.salary
                        ? `${entry.job.salary.currency} ${entry.job.salary.min === null ? t("Unknown lower bound") : fmt.number(entry.job.salary.min)} – ${entry.job.salary.max === null ? t("Unknown upper bound") : fmt.number(entry.job.salary.max)} / ${t(entry.job.salary.interval)}`
                        : t("Salary undisclosed")}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("Minimum experience")}</dt>
                    <dd>
                      {entry.job.conditions.experienceYears === null
                        ? t("Not stated by the source")
                        : t("{n} years", { n: entry.job.conditions.experienceYears })}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("Work authorization")}</dt>
                    <dd>
                      {entry.job.conditions.workAuthorization || t("Not stated by the source")}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("Education")}</dt>
                    <dd>{entry.job.conditions.education || t("Not stated by the source")}</dd>
                  </div>
                </dl>
                {entry.job.requirements.map((group) => (
                  <section key={group.priority}>
                    <h3>
                      {group.priority === "mandatory"
                        ? t("Mandatory requirements")
                        : t("Preferred requirements")}
                    </h3>
                    {group.total ? (
                      <>
                        <ul>
                          {group.items.map((text, i) => (
                            <li lang="en" key={i}>
                              {text}
                            </li>
                          ))}
                        </ul>
                        {group.total > group.items.length && (
                          <p className="muted">
                            {t(
                              "Showing {shown} of {total}; open the full role for every requirement.",
                              { shown: group.items.length, total: group.total },
                            )}
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="muted">{t("None listed")}</p>
                    )}
                  </section>
                ))}
                <h3>{t("Sources")}</h3>
                <ul>
                  {entry.job.sources.map((source) => (
                    <li key={source.url}>
                      <a
                        className="text-link"
                        href={source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {source.publisher} ↗
                      </a>
                    </li>
                  ))}
                </ul>
                <Link className="button secondary" href={`/roles/${entry.id}/`}>
                  {t("Full role details and sources")}
                </Link>
              </article>
            ),
          )}
        </div>
      )}
    </div>
  );
}
