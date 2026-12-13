"use client";

import { ChevronDown, SearchCheck } from "lucide-react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import { localizedJobText, type PublishedJob } from "@/modules/jobs/model";
import { catalogOpeningSource } from "@/modules/jobs/source-checks";
import { openingAnchor } from "./catalog-return";
import { employerStatusLabel } from "./employer-status-label";
import { useOpeningChecks } from "./use-opening-checks";
import styles from "./catalog-listing-review.module.css";

export function CatalogListingReview({ jobs, asOf }: { jobs: PublishedJob[]; asOf: number }) {
  const { t, locale } = useI18n();
  const getCheck = useOpeningChecks(true);
  const checks = jobs.flatMap((job) => {
    const source = catalogOpeningSource(job, asOf);
    const check = source && getCheck(job, source.id);
    return check ? [{ job, ...check }] : [];
  });
  if (!checks.length) return null;

  const next = checks.filter(({ result }) => !result).slice(0, 3);
  const busy = checks.some(({ result }) => result === "checking");
  const completed = checks.flatMap(({ job, result, url }) => {
    if (!result || result === "checking") return [];
    const observation = result === "failed" ? null : result;
    return [
      { job, url, status: observation?.status ?? "unavailable", time: observation?.checkedAt },
    ];
  });
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" });
  return (
    <details className={styles.review}>
      <summary>
        <SearchCheck size={19} aria-hidden="true" />
        {t("Check listings before applying")}
        <span>
          {t("{done} of {total} checked", { done: completed.length, total: checks.length })}
        </span>
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <div className={styles.body}>
        <p>
          {t(
            "Check up to three employer sites at a time, in search order. Select a title to revisit the role or retry a check.",
          )}
        </p>
        {jobs.length > checks.length && (
          <p>
            {t("Check the remaining {count} manually on the original sites.", {
              count: jobs.length - checks.length,
            })}
          </p>
        )}
        <div className={styles.action}>
          <button
            type="button"
            className="button secondary"
            aria-disabled={busy || !next.length}
            onClick={() => {
              if (!busy) next.forEach(({ run }) => void run());
            }}
          >
            {busy
              ? t("Checking employer listings…")
              : next.length
                ? t("Check next {count}", { count: next.length })
                : t("All checks attempted")}
          </button>
          {!busy && next.length > 0 && (
            <span>{Array.from(new Set(next.map(({ job }) => job.company))).join(" · ")}</span>
          )}
        </div>
        <strong role="status">
          {completed.length > 0 &&
            t("Found {listed} · Not found {missing} · Could not check {unknown}", {
              listed: completed.filter(({ status }) => status === "listed").length,
              missing: completed.filter(({ status }) => status === "not-listed").length,
              unknown: completed.filter(({ status }) => status === "unavailable").length,
            })}
        </strong>
        {completed.length > 0 && (
          <ul>
            {completed.map(({ job, url, status, time }) => {
              const text = localizedJobText(job, locale);
              return (
                <li key={job.versionId}>
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => {
                      const card = document.getElementById(openingAnchor(job.id));
                      card?.focus({ preventScroll: true });
                      card?.scrollIntoView({ block: "center" });
                    }}
                  >
                    {job.company} · <span lang={text.lang}>{text.title}</span>
                  </button>
                  <div data-status={status}>
                    {employerStatusLabel(status, t)}
                    {time && status !== "unavailable" && (
                      <time dateTime={time}>{date.format(new Date(time))}</time>
                    )}
                  </div>
                  <div className={styles.links}>
                    <a className="text-link" href={url} target="_blank" rel="noopener noreferrer">
                      {t("View original opening")}
                      <span className="sr-only">
                        {" "}
                        · {text.title} · {t("Opens in a new tab")}
                      </span>
                    </a>
                    {status === "listed" && (
                      <Link className="text-link" href={`/prepare/?job=${job.id}`} prefetch={false}>
                        {t("Prepare for this role")}
                        <span className="sr-only"> · {text.title}</span>
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </details>
  );
}
