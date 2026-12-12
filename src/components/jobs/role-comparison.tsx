"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { PageHeading } from "../ui/page-heading";
import { levelLabels } from "./job-card";
import { EmployerCheckStatus } from "./employer-check-status";
import { ComparisonLearning } from "./comparison-learning";
import { ComparisonTracking } from "./comparison-tracking";
import {
  comparisonHref,
  sharedRequiredSkills,
  type ComparisonEntry,
  type ComparisonJob,
} from "@/modules/jobs/comparison";
import "./role-comparison.css";
export function RoleComparison({
  entries,
  openStudy = false,
  focus,
}: {
  entries: ComparisonEntry[] | null;
  openStudy?: boolean;
  focus?: string;
}) {
  const { t, fmt, locale } = useI18n();
  const learning = useMemo(
    () => (entries ? sharedRequiredSkills(entries, focus) : null),
    [entries, focus],
  );
  const [share, setShare] = useState<{ path: string; fallbackUrl: string | null } | null>(null);
  const publicJobs = (entries ?? []).flatMap((entry) =>
    entry.state === "available" && entry.job.sources.some((source) => !source.isDemo)
      ? [entry.job]
      : [],
  );
  const shortlistPath = comparisonHref(publicJobs.map((job) => job.id));
  const shareResult = share?.path === shortlistPath ? share : null;
  const facts = (job: ComparisonJob) => [
    [t("Location"), job.location || t("Location not specified")],
    [t("Workplace"), job.workplace ? t(job.workplace) : t("Workplace not specified")],
    [t("Level"), job.level ? t(levelLabels[job.level]) : t("Level not specified")],
    [
      t("Salary"),
      job.salary
        ? `${job.salary.currency} ${job.salary.min === null ? t("Unknown lower bound") : fmt.number(job.salary.min)} – ${job.salary.max === null ? t("Unknown upper bound") : fmt.number(job.salary.max)} / ${t(job.salary.interval)}`
        : t("Salary undisclosed"),
    ],
    [
      t("Minimum experience"),
      job.conditions.experienceYears === null
        ? t("Not stated by the source")
        : t("{n} years", { n: job.conditions.experienceYears }),
    ],
    [t("Work authorization"), job.conditions.workAuthorization || t("Not stated by the source")],
    [t("Education"), job.conditions.education || t("Not stated by the source")],
  ];
  const validation = (job: ComparisonJob) =>
    job.lastValidatedAt
      ? t("Last successful validation: {date}.", {
          date:
            new Intl.DateTimeFormat(locale, {
              year: "numeric",
              month: "short",
              day: "numeric",
              timeZone: "UTC",
            }).format(Date.parse(job.lastValidatedAt)) + " UTC",
        })
      : t("Last successful validation: Not yet independently validated.");
  function publicUrl(path: string) {
    return new URL(`${process.env.NEXT_PUBLIC_BASE_PATH || ""}${path}`, window.location.origin)
      .href;
  }
  async function copyShortlist() {
    const url = publicUrl(shortlistPath);
    try {
      await navigator.clipboard.writeText(url);
      setShare({ path: shortlistPath, fallbackUrl: null });
    } catch {
      setShare({ path: shortlistPath, fallbackUrl: url });
    }
  }
  function downloadShortlist() {
    const notes = [
      t("Published role comparison"),
      publicUrl(shortlistPath),
      t(
        "Compare salary only in the same currency and pay period. Remote does not establish worldwide eligibility or work authorization.",
      ),
      ...publicJobs.flatMap((job) => [
        "",
        `${job.title} · ${job.company}`,
        publicUrl(`/roles/${job.id}/`),
        ...facts(job).map(([label, value]) => `${label} · ${value}`),
        validation(job),
        ...job.requirements.flatMap(({ priority, total, items }) => [
          priority === "mandatory" ? t("Mandatory requirements") : t("Preferred requirements"),
          ...(items.length ? items.map((item) => `- ${item}`) : [t("None listed")]),
          ...(total > items.length
            ? [
                t("Showing {shown} of {total}; open the full role for every requirement.", {
                  shown: items.length,
                  total,
                }),
              ]
            : []),
        ]),
        t("Sources"),
        ...job.sources
          .filter((source) => !source.isDemo && source.employerCheck?.status !== "not-listed")
          .map((source) => `- ${source.publisher} · ${source.url}`),
      ]),
    ].join("\n");
    const url = URL.createObjectURL(new Blob([notes + "\n"], { type: "text/plain;charset=utf-8" }));
    const download = document.createElement("a");
    download.href = url;
    download.download = "role-comparison.txt";
    download.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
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
      {publicJobs.length >= 2 && (
        <section className="comparison-share" aria-label={t("Published role comparison")}>
          <div className="button-row">
            <button className="button secondary" type="button" onClick={() => void copyShortlist()}>
              {t("Copy shortlist link")}
            </button>
            <button className="button secondary" type="button" onClick={downloadShortlist}>
              {t("Download comparison notes")}
            </button>
          </div>
          {shareResult && !shareResult.fallbackUrl && (
            <p role="status">{t("Shortlist link copied.")}</p>
          )}
          {shareResult?.fallbackUrl && (
            <label>
              {t("Shortlist link")}
              <input
                className="text-input"
                type="url"
                readOnly
                value={shareResult.fallbackUrl}
                onFocus={(event) => event.currentTarget.select()}
              />
            </label>
          )}
          {process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" && (
            <ComparisonTracking key={shortlistPath} jobs={publicJobs} />
          )}
        </section>
      )}
      {entries && learning && (
        <ComparisonLearning
          key={`${openStudy}:${focus ?? ""}:${entries
            .map((entry) => (entry.state === "available" ? entry.job.versionId : entry.id))
            .join(",")}`}
          initiallyOpen={openStudy}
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
                      <time dateTime={entry.job.lastValidatedAt}>{validation(entry.job)}</time>
                    ) : (
                      validation(entry.job)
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
                  {facts(entry.job).map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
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
