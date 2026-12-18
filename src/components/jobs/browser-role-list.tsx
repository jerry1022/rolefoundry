"use client";

import { useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { downloadFile } from "@/lib/download-file";
import { savedOpeningTrackerCsv } from "@/modules/applications/export";
import { useI18n } from "@/lib/i18n";
import { localizedJobText, type PublishedJob } from "@/modules/jobs/model";
import { maxComparedRoles } from "@/modules/jobs/comparison";
import { hasRecentSourceValidation, preferredOpeningSource } from "@/modules/jobs/source-checks";
import { BrowserRoleLookup, useBrowserRoleLookup } from "./browser-role-lookup";
import { OpeningStatus } from "./opening-status";
import { searchSkills } from "@/modules/jobs/search-skills";
import type { CatalogClient } from "@/modules/jobs/ports";
import {
  type BrowserRole,
  useBrowserRoles,
  browserRoleLimit,
  browserRolesAnchor,
  savedExamplesAnchor,
  keepBrowserRole,
  forgetBrowserRole,
  clearBrowserRoles,
} from "./browser-roles";
import styles from "./browser-role-list.module.css";
import { BrowserFollowUpCalendar } from "./browser-follow-up-calendar";
import { BrowserAgenda, BrowserProgressEditor, useBrowserDay } from "./browser-progress";

const BrowserRoleStudy = dynamic(() =>
  import("./browser-role-study").then((module) => module.BrowserRoleStudy),
);

type BrowserListProps = {
  catalog: Pick<CatalogClient, "list" | "find">;
  comparisonIds: readonly string[];
  onCompare: (id: string, title: string) => void;
  missing: ReadonlySet<string>;
  onListingCheck: (version: string, listed: boolean) => void;
};

export function BrowserRoleList({
  catalog,
  comparisonIds,
  onCompare,
  missing,
  onListingCheck,
}: BrowserListProps) {
  const { t } = useI18n();
  const roles = useBrowserRoles();
  const [failed, setFailed] = useState(false);
  const [sample, setSample] = useState<PublishedJob[]>();
  const [individual, setIndividual] = useState<Record<string, PublishedJob>>({});
  const [loading, setLoading] = useState(false);
  const [retry, setRetry] = useState(false);
  const today = useBrowserDay();
  const tracking = roles.some((row) => row.progress);

  async function check() {
    setRetry(false);
    setLoading(true);
    setSample(undefined);
    setIndividual({});
    try {
      const result = await catalog.list(
        { q: "", sort: "newest", limit: 50 },
        AbortSignal.timeout(10000),
      );
      setSample(searchSkills(result.data, Date.now()).eligible);
    } catch {
      setRetry(true);
    } finally {
      setLoading(false);
    }
  }
  function downloadTracker() {
    const site = new URL((process.env.NEXT_PUBLIC_BASE_PATH ?? "") + "/", window.location.origin);
    const csv = savedOpeningTrackerCsv(
      roles,
      [
        t("Role title"),
        t("Company"),
        t("Application stage"),
        t("Date applied"),
        t("Resume version used"),
        t("Next step"),
        t("Next follow-up date"),
        t("Public role link"),
        t("Application preparation"),
      ],
      site.href,
      new Map(
        roles.flatMap(({ id, progress }) =>
          progress ? [[id, { ...progress, stage: t(progress.stage) }] as const] : [],
        ),
      ),
    );
    downloadFile("rolefoundry-job-tracker.csv", csv, "text/csv;charset=utf-8");
  }

  if (!roles.length) return null;
  return (
    <section
      id={browserRolesAnchor}
      className={styles.list}
      tabIndex={-1}
      aria-label={t("Roles saved in this browser")}
    >
      <h2>
        {t("Roles saved in this browser")} · {roles.length}/{browserRoleLimit}
      </h2>
      <BrowserAgenda roles={roles} today={today} />
      <BrowserFollowUpCalendar roles={roles} today={today} />
      <p>
        {t(
          "Anyone using this browser can see these saved roles. They stay separate from your account.",
        )}
      </p>
      <p className="muted">
        {t(
          "Check up to 50 recent openings to compare roles and plan practice for two or more saved versions. You can look up older links individually.",
        )}
      </p>
      <div className="button-row">
        <button type="button" className="button secondary" disabled={loading} onClick={check}>
          {loading
            ? t("Loading public requirements…")
            : retry
              ? t("Job list unavailable. Retry search")
              : t("Check for roles to compare")}
        </button>
        <Link className="text-link" prefetch={false} href={`/resume/#${savedExamplesAnchor}`}>
          {t("Review saved roles with my resume examples")}
        </Link>
        <button
          type="button"
          className="text-link"
          onClick={() => {
            if (
              window.confirm(
                tracking
                  ? t(
                      "Clear all roles and their application progress from this browser? Account bookmarks will stay in place.",
                    )
                  : t(
                      "Clear the browser list? Account bookmarks and your separate comparison will stay in place.",
                    ),
              )
            )
              setFailed(!clearBrowserRoles());
          }}
        >
          {t("Clear browser list")}
        </button>
      </div>
      <details className={styles.tracker}>
        <summary>{t("Track these applications in a spreadsheet")}</summary>
        <p>
          {tracking
            ? t(
                "This file includes all {count} saved roles, public links, application stages and dates. Keep it private.",
                { count: roles.length },
              )
            : t(
                "Download all {count} roles saved in this browser, with public links and blank columns for your progress. Check each opening again before applying.",
                { count: roles.length },
              )}
        </p>
        <button type="button" className="button secondary" onClick={downloadTracker}>
          {t("Download job tracker (CSV)")}
        </button>
      </details>
      {failed && (
        <p role="alert">
          {t(
            "Could not update this browser’s list. Check storage settings or keep the public link.",
          )}
        </p>
      )}
      {sample && (
        <p role="status">
          {t("Found in the current sample · {n} of {total}", {
            n: roles.filter((row) => sample.some((job) => job.id === row.id)).length,
            total: roles.length,
          })}
        </p>
      )}
      {sample && roles.length >= 2 && (
        <BrowserRoleStudy roles={roles} sample={sample} individual={individual} missing={missing} />
      )}
      <ul>
        {roles.map((row) => (
          <SavedRoleRow
            key={row.id}
            row={row}
            today={today}
            sample={sample}
            onResolved={(job) => setIndividual((current) => ({ ...current, [job.id]: job }))}
            catalog={catalog}
            comparisonIds={comparisonIds}
            onCompare={onCompare}
            onRemove={() => {
              if (
                !row.progress ||
                window.confirm(
                  t("Remove this role and its application progress from this browser?"),
                )
              )
                setFailed(!forgetBrowserRole(row.id));
            }}
            missing={missing}
            onListingCheck={onListingCheck}
          />
        ))}
      </ul>
    </section>
  );
}

function SavedRoleRow({
  row,
  today,
  sample,
  onResolved,
  catalog,
  comparisonIds,
  onCompare,
  onRemove,
  missing,
  onListingCheck,
}: BrowserListProps & {
  row: BrowserRole;
  today: string;
  sample?: PublishedJob[];
  onResolved: (job: PublishedJob) => void;
  onRemove: () => void;
}) {
  const { t, locale } = useI18n();
  const [updateFailed, setUpdateFailed] = useState(false);
  const { job, lookup, checkOne } = useBrowserRoleLookup(row, sample, catalog, onResolved);
  const title = job ? localizedJobText(job, locale).title : row.title;
  const selected = comparisonIds.includes(row.id);
  const now = Date.now();
  const opening = job && preferredOpeningSource(job.sources, now);
  const notListed = job && missing.has(job.versionId);
  return (
    <li className="panel">
      <small>{job?.company ?? row.company}</small>
      <h3>
        <Link className="text-link" prefetch={false} href={"/roles/" + row.id + "/"}>
          {title}
        </Link>
      </h3>
      <BrowserProgressEditor role={row} today={today} />
      {sample && !job && <BrowserRoleLookup title={title} lookup={lookup} checkOne={checkOne} />}
      {job && (
        <>
          <p className="muted">
            {job.location || t("Location not specified")} ·{" "}
            {job.workplace ? t(job.workplace) : t("Workplace not specified")}
          </p>
          {row.versionId !== job.versionId && (
            <>
              <p>{t("Updated since you saved it. Review the current requirements.")}</p>
              {!notListed && (
                <button
                  className="text-link"
                  type="button"
                  onClick={() => setUpdateFailed(!keepBrowserRole(job))}
                >
                  {t("Replace saved version in this browser")}
                  <span className="sr-only"> · {title}</span>
                </button>
              )}
              {updateFailed && (
                <p role="alert">
                  {t(
                    "Could not update this browser’s list. Check storage settings or keep the public link.",
                  )}
                </p>
              )}
            </>
          )}
          <p className="muted" aria-live="polite">
            {notListed
              ? t(
                  "This role was missing from the employer’s site. Check it again before comparing.",
                )
              : hasRecentSourceValidation(job.sources, now)
                ? t("Source verified in the past 7 days")
                : t("No recent verification")}
          </p>
          {opening && (
            <OpeningStatus
              shareInCatalog
              key={job.versionId + opening.id + opening.url}
              job={job}
              sourceId={opening.id}
              onListingCheck={onListingCheck}
            />
          )}
        </>
      )}
      {(job || selected) && (
        <label className="catalog-compare-toggle">
          <input
            type="checkbox"
            disabled={!selected && (notListed || comparisonIds.length >= maxComparedRoles)}
            checked={selected}
            aria-label={t("Compare {title}", { title })}
            onChange={() => onCompare(row.id, job?.title ?? row.title)}
          />
          {t("Add to comparison")}
        </label>
      )}
      <button className="text-link" type="button" onClick={onRemove}>
        {t("Remove from this browser")}
        <span className="sr-only"> · {title}</span>
      </button>
    </li>
  );
}
