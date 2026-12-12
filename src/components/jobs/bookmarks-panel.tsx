"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { BookmarkPage } from "@/modules/jobs/model";
import type { BookmarkClient } from "@/modules/jobs/ports";
import { ApplicationError } from "@/modules/platform/errors";
import { maxComparedRoles } from "@/modules/jobs/comparison";
import { jobSearchHref } from "@/modules/jobs/search-link";
import { widerJobSearch } from "@/modules/jobs/search-recovery";
import { EmployerCheckStatus } from "./employer-check-status";
import { msg, useI18n } from "@/lib/i18n";
export function BookmarksPanel({
  client,
  onOpen,
  onChange,
  comparisonIds,
  onCompare,
}: {
  client: BookmarkClient;
  onOpen: (id: string) => Promise<void>;
  onChange: (removedId: string) => void;
  comparisonIds: readonly string[];
  onCompare: (id: string, title: string) => void;
}) {
  const { t } = useI18n();
  const [page, setPage] = useState<BookmarkPage | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [signedOut, setSignedOut] = useState(false);
  function failed(error: unknown) {
    setError(
      error instanceof ApplicationError ? error.message : msg("Unable to load saved roles."),
    );
    setSignedOut(error instanceof ApplicationError && error.status === 401);
  }
  useEffect(() => {
    let active = true;
    void client
      .list({ limit: 20 })
      .then((value) => {
        if (active) setPage(value);
      })
      .catch((error) => {
        if (active) failed(error);
      });
    return () => {
      active = false;
    };
  }, [client]);
  async function remove(id: string) {
    setBusy(true);
    setError("");
    try {
      await client.remove(id);
      setPage(
        (current) =>
          current && { ...current, data: current.data.filter((job) => job.jobId !== id) },
      );
      onChange(id);
      setPage(await client.list({ limit: 20 }));
    } catch (error) {
      failed(error);
    } finally {
      setBusy(false);
    }
  }
  if (signedOut)
    return (
      <section className="section-block">
        <h2>{t("Account bookmarks")}</h2>
        <p className="muted">
          {t(
            "On a public job card, choose Save role and then Save in this browser to keep a local list.",
          )}
        </p>
        <Link className="button secondary" href="/account/" prefetch={false}>
          {t("Sign in to see saved roles")}
        </Link>
      </section>
    );
  return (
    <section className="section-block">
      <h2>{t("Account bookmarks")}</h2>
      <p className="muted">
        {t(
          "Private account bookmarks. Retired roles retain their saved title and source reference.",
        )}
      </p>
      {error && (
        <div className="notice" role="alert">
          <p>{t(error)}</p>
          <button
            className="button secondary"
            disabled={busy}
            onClick={() => {
              setError("");
              void client.list({ limit: 20 }).then(setPage).catch(failed);
            }}
          >
            {t("Reload saved roles")}
          </button>
        </div>
      )}
      {!error && !page && <p role="status">{t("Loading saved roles…")}</p>}
      {page?.data.some((job) => job.available && job.employerCheck?.status !== "not-listed") && (
        <p className="muted">
          {t("Select two or three roles to find skills they share and courses to practice them.")}
        </p>
      )}
      {page && !page.data.length && (
        <div className="panel">
          <h3>{t("No saved roles yet")}</h3>
          <p>{t("Browse published openings and save a role to this account.")}</p>
        </div>
      )}
      <div className="catalog-results">
        {page?.data.map((bookmark) => (
          <article className="panel" key={bookmark.jobId}>
            <h3>{bookmark.title}</h3>
            <p>{bookmark.company}</p>
            <p className="muted">
              {bookmark.available
                ? t("Available in the catalog")
                : t("Retired or unavailable; saved snapshot retained")}
            </p>
            {bookmark.employerCheck && <EmployerCheckStatus check={bookmark.employerCheck} />}
            {bookmark.available && bookmark.employerCheck?.status !== "not-listed" && (
              <label className="catalog-compare-toggle">
                <input
                  type="checkbox"
                  checked={comparisonIds.includes(bookmark.jobId)}
                  disabled={
                    busy ||
                    (comparisonIds.length >= maxComparedRoles &&
                      !comparisonIds.includes(bookmark.jobId))
                  }
                  onChange={() => onCompare(bookmark.jobId, bookmark.title)}
                  aria-label={t("Compare {title}", { title: bookmark.title })}
                />
                {t("Add to comparison")}
              </label>
            )}
            <div className="button-row">
              {bookmark.available && (
                <button
                  className="button secondary"
                  disabled={busy}
                  onClick={() => void onOpen(bookmark.jobId).catch(failed)}
                >
                  {t("View current role")}
                </button>
              )}
              {bookmark.available && process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" && (
                <Link
                  className="button secondary"
                  prefetch={false}
                  href={`/applications/?job=${bookmark.jobId}`}
                >
                  {t("Prepare a tracking record")}
                </Link>
              )}
              {(!bookmark.available || bookmark.employerCheck?.status === "not-listed") && (
                <Link
                  className="button secondary"
                  prefetch={false}
                  href={jobSearchHref(widerJobSearch())}
                >
                  {t("Browse verified roles")}
                </Link>
              )}
              <a
                className="button secondary"
                href={bookmark.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("Original source ↗")}
              </a>
              <button
                className="button secondary"
                disabled={busy}
                onClick={() => void remove(bookmark.jobId)}
              >
                {t("Remove saved role")}
              </button>
            </div>
          </article>
        ))}
      </div>
      {page?.nextCursor && (
        <button
          className="button secondary"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void client
              .list({ limit: 20, cursor: page.nextCursor! })
              .then((next) => setPage({ ...next, data: [...page.data, ...next.data] }))
              .catch(failed)
              .finally(() => setBusy(false));
          }}
        >
          {t("Load more saved roles")}
        </button>
      )}
    </section>
  );
}
