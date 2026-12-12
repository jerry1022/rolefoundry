"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import { localizedJobText, type PublishedJob } from "@/modules/jobs/model";
import { roleSignInHref } from "@/modules/jobs/role-signin";
import { maxComparedRoles } from "@/modules/jobs/comparison";
import { hasRecentSourceValidation, preferredOpeningSource } from "@/modules/jobs/source-checks";
import { ApplicationError } from "@/modules/platform/errors";
import { OpeningStatus } from "./opening-status";
import { searchSkills } from "@/modules/jobs/search-skills";
import type { CatalogClient } from "@/modules/jobs/ports";
import {
  type BrowserRole,
  useBrowserRoles,
  browserRoleLimit,
  browserRolesAnchor,
  keepBrowserRole,
  forgetBrowserRole,
  clearBrowserRoles,
} from "./browser-roles";
import styles from "./browser-role-list.module.css";

export function BrowserSaveOffer({ job, onShow }: { job: PublishedJob; onShow?: () => void }) {
  const { t } = useI18n();
  const roles = useBrowserRoles();
  const current = roles.find((row) => row.id === job.id);
  const [failed, setFailed] = useState(false);
  const full = !current && roles.length >= browserRoleLimit;
  const action = () => {
    setFailed(!(current ? forgetBrowserRole(job.id) : keepBrowserRole(job)));
  };
  return (
    <div className={styles.offer}>
      <p>
        {t(
          "Anyone using this browser can see these saved roles. They stay separate from your account.",
        )}
      </p>
      <p role="status">
        {current
          ? t("Saved in this browser.")
          : full
            ? t("Your browser list is full. Remove a role before saving another.")
            : null}
      </p>
      {failed && (
        <p role="alert">
          {t(
            "Could not update this browser’s list. Check storage settings or keep the public link.",
          )}
        </p>
      )}
      <div className="button-row">
        <button type="button" className="button secondary" disabled={full} onClick={action}>
          {current ? t("Remove from this browser") : t("Save in this browser")}
        </button>
        {roles.length > 0 &&
          (onShow ? (
            <button type="button" className="text-link" onClick={onShow}>
              {t("View browser list")}
            </button>
          ) : (
            <Link className="text-link" href={"/jobs/#" + browserRolesAnchor} prefetch={false}>
              {t("View browser list")}
            </Link>
          ))}
        <Link className="text-link" href={roleSignInHref(job.id)} prefetch={false}>
          {t("Sign in to save roles")}
        </Link>
      </div>
    </div>
  );
}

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
  const [loading, setLoading] = useState(false);
  const [retry, setRetry] = useState(false);

  async function check() {
    setRetry(false);
    setLoading(true);
    setSample(undefined);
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
      <p>
        {t(
          "Anyone using this browser can see these saved roles. They stay separate from your account.",
        )}
      </p>
      <p className="muted">
        {t(
          "Check up to 50 recent public openings to compare roles. An older link may still work even if it is missing here.",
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
        <button
          type="button"
          className="text-link"
          onClick={() => {
            if (
              window.confirm(
                t(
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
      <ul>
        {roles.map((row) => (
          <SavedRoleRow
            key={row.id}
            row={row}
            sample={sample}
            catalog={catalog}
            comparisonIds={comparisonIds}
            onCompare={onCompare}
            onRemove={() => setFailed(!forgetBrowserRole(row.id))}
            missing={missing}
            onListingCheck={onListingCheck}
          />
        ))}
      </ul>
    </section>
  );
}

type Lookup = "loading" | "offline" | "unpublished" | "ineligible" | PublishedJob;

function SavedRoleRow({
  row,
  sample,
  catalog,
  comparisonIds,
  onCompare,
  onRemove,
  missing,
  onListingCheck,
}: BrowserListProps & {
  row: BrowserRole;
  sample?: PublishedJob[];
  onRemove: () => void;
}) {
  const { t, locale } = useI18n();
  const [lookup, setLookup] = useState<Lookup>();
  const request = useRef<AbortController | null>(null);
  const [updateFailed, setUpdateFailed] = useState(false);
  useEffect(() => {
    setLookup(undefined);
    return () => request.current?.abort();
  }, [sample]);
  // The sample is anonymous. Looking up a specific public ID requires a separate click.
  async function checkOne() {
    const controller = new AbortController();
    request.current = controller;
    setLookup("loading");
    try {
      const result = await catalog.find(
        row.id,
        AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      );
      if (controller.signal.aborted) return;
      if (result.id !== row.id) setLookup("offline");
      else setLookup(searchSkills([result], Date.now()).eligible[0] ?? "ineligible");
    } catch (error) {
      if (!controller.signal.aborted)
        setLookup(
          error instanceof ApplicationError && error.status === 404 ? "unpublished" : "offline",
        );
    }
  }

  const job =
    sample?.find((candidate) => candidate.id === row.id) ??
    (typeof lookup === "object" ? lookup : undefined);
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
      {sample && !job && (
        <>
          <p className="muted" aria-live="polite">
            {lookup === "offline"
              ? t("This role could not load. Please try again.")
              : lookup === "unpublished"
                ? t("This role is no longer publicly available.")
                : lookup === "ineligible"
                  ? t("This listing needs a source review before comparison.")
                  : t("Outside this sample. Look up this saved role individually.")}
          </p>
          <button
            className="text-link"
            type="button"
            disabled={lookup === "loading"}
            onClick={checkOne}
          >
            {lookup === "loading"
              ? t("Loading public requirements…")
              : lookup
                ? t("Check this role again")
                : t("Look up this role")}
            <span className="sr-only"> · {title}</span>
          </button>
        </>
      )}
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
