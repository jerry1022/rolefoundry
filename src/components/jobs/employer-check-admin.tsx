"use client";

import { useState } from "react";
import { msg, useI18n } from "@/lib/i18n";
import { ApplicationError } from "@/modules/platform/errors";
import { employerPostingUrl, employerCheckAdminSchema } from "@/modules/jobs/employer-posting";
import { querySchema, type PublishedJob } from "@/modules/jobs/model";
import type { CatalogClient, EmployerPostingClient } from "@/modules/jobs/ports";
import { unlinkedDirectPostings } from "@/modules/jobs/direct-posting-review";
import { EmployerCheckStatus } from "./employer-check-status";
import type { z } from "zod";

type Selection = { jobId: string; sourceLinkId: string };
export function EmployerCheckAdministration({
  catalog,
  client,
}: {
  catalog: CatalogClient;
  client: EmployerPostingClient;
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PublishedJob[] | null>(null);
  const [review, setReview] = useState<{
    entries: ReturnType<typeof unlinkedDirectPostings>;
    scanned: number;
    more: boolean;
  } | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [url, setUrl] = useState("");
  const [check, setCheck] = useState<z.infer<typeof employerCheckAdminSchema> | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function perform(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
    } catch (error) {
      setError(
        error instanceof ApplicationError
          ? error.message
          : msg("The employer posting check could not be loaded or saved."),
      );
    } finally {
      setBusy(false);
    }
  }

  async function loadDirectSources() {
    const page = await catalog.list(
      querySchema.parse({ q: query.trim() || undefined, sort: "newest", limit: 50 }),
    );
    setReview({
      entries: unlinkedDirectPostings(page.data, Date.now()),
      scanned: page.data.length,
      more: Boolean(page.nextCursor),
    });
    setResults(null);
    setSelection(null);
  }

  async function open(next: Selection, proposedUrl = "") {
    const value = await client.read(next.sourceLinkId);
    if (proposedUrl && value) {
      setError(msg("This posting changed. Reload the review list before continuing."));
      return false;
    }
    setSelection(next);
    setCheck(value);
    setUrl(value ? employerPostingUrl(value.posting) : proposedUrl);
    return true;
  }

  async function save(active: Selection, value: string | null) {
    if (review) {
      const entry = review.entries.find(({ source }) => source.id === active.sourceLinkId);
      const latest = await catalog.find(active.jobId);
      const current = unlinkedDirectPostings([latest], Date.now()).find(
        ({ source }) => source.id === active.sourceLinkId,
      );
      if (
        !current ||
        !entry ||
        latest.versionId !== entry.job.versionId ||
        current.source.url !== entry.source.url ||
        current.href !== value ||
        (await client.read(active.sourceLinkId))
      ) {
        setError(msg("This posting changed. Reload the review list before continuing."));
        setSelection(null);
        setResults(null);
        setReview(null);
        return;
      }
    }
    const updated = await client.save(active.sourceLinkId, active.jobId, value);
    if (updated && review) {
      setReview({
        ...review,
        entries: review.entries.filter(({ source }) => source.id !== active.sourceLinkId),
      });
      setSelection(null);
      setResults(null);
    }
    setCheck(updated);
    setUrl(updated ? employerPostingUrl(updated.posting) : "");
    setMessage(
      updated ? msg("Employer posting check saved.") : msg("Employer posting check removed."),
    );
  }

  return (
    <div>
      <p>
        {t(
          "Link a verified employer posting to a published source. Its availability is checked separately from the source listing.",
        )}
      </p>
      {error && (
        <p className="notice" role="alert">
          {t(error)}
        </p>
      )}
      {message && <p role="status">{t(message)}</p>}
      <form
        className="profile-form-fields"
        onSubmit={(event) => {
          event.preventDefault();
          void perform(async () => {
            const page = await catalog.list(querySchema.parse({ q: query, limit: 10 }));
            setReview(null);
            setResults(page.data);
            setSelection(null);
          });
        }}
      >
        <label>
          {t("Find a published job")}
          <input
            className="text-input"
            value={query}
            maxLength={200}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <button type="submit" className="button secondary" disabled={busy || !query.trim()}>
          {t("Find jobs for employer checks")}
        </button>
        <button
          type="button"
          className="button secondary"
          disabled={busy}
          onClick={() => void perform(loadDirectSources)}
        >
          {t("Find direct postings without scheduled checks")}
        </button>
      </form>
      {review && (
        <section className="section-block" aria-label={t("Direct postings to review")}>
          <h3>{t("Direct postings to review")}</h3>
          <p>
            {t(
              "Reviewed {scanned} search results. Direct posting links without scheduled checks · {count}",
              {
                scanned: review.scanned,
                count: review.entries.length,
              },
            )}
          </p>
          {review.more && (
            <p>
              {t("Only the newest 50 results were scanned. Narrow your search for other postings.")}
            </p>
          )}
          <p>
            {t(
              "Confirm the employer, role and location on the original board before saving. Reviewing a link schedules nothing.",
            )}
          </p>
          {selection && (
            <button
              type="button"
              className="button secondary"
              disabled={busy}
              onClick={() => {
                setSelection(null);
                setResults(null);
              }}
            >
              {t("Back to the review list")}
            </button>
          )}
          {review.entries
            .filter(({ source }) => !selection || selection.sourceLinkId === source.id)
            .map(({ job, source, href }) => (
              <article key={source.id}>
                <h4>
                  {job.company} · {job.title}
                </h4>
                <p>
                  {job.location || t("Location not specified")} · {source.name}
                </p>
                <div className="button-row">
                  <a className="text-link" href={href} target="_blank" rel="noopener noreferrer">
                    {t("View original opening")}
                    <span className="sr-only"> · {t("Opens in a new tab")}</span>
                  </a>
                  {!selection && (
                    <button
                      type="button"
                      className="button secondary"
                      disabled={busy}
                      onClick={() =>
                        void perform(async () => {
                          if (await open({ jobId: job.id, sourceLinkId: source.id }, href))
                            setResults([job]);
                        })
                      }
                    >
                      {t("Review this posting")}
                    </button>
                  )}
                </div>
              </article>
            ))}
        </section>
      )}
      {results?.length === 0 && <p role="status">{t("No published roles match these filters")}</p>}
      {results?.map((job) => (
        <section key={job.id} className="section-block">
          <h3>
            {job.title} · {job.company}
          </h3>
          {!review &&
            job.sources
              .filter((source) => !source.isDemo)
              .map((source) => (
                <button
                  type="button"
                  key={source.id}
                  className="button secondary"
                  disabled={busy}
                  aria-pressed={selection?.sourceLinkId === source.id}
                  onClick={() =>
                    void perform(() => open({ jobId: job.id, sourceLinkId: source.id }))
                  }
                >
                  {t("Manage employer check for {source}", { source: source.name })}
                </button>
              ))}
          {selection?.jobId === job.id && (
            <form
              className="profile-form-fields"
              onSubmit={(event) => {
                event.preventDefault();
                if (url.trim()) void perform(() => save(selection, url));
              }}
            >
              <label>
                {t("Employer posting URL")}
                <input
                  type="url"
                  readOnly={!!review}
                  value={url}
                  className="text-input"
                  maxLength={2048}
                  onChange={(event) => setUrl(event.target.value)}
                />
              </label>
              {check && <EmployerCheckStatus check={check} />}
              <div className="button-row">
                <button className="button secondary" type="submit" disabled={busy || !url.trim()}>
                  {t("Save employer posting")}
                </button>
                {!review && (
                  <button
                    className="button secondary"
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void perform(async () => setCheck(await client.read(selection.sourceLinkId)))
                    }
                  >
                    {t("Refresh employer check")}
                  </button>
                )}
                {check && (
                  <button
                    className="button secondary"
                    type="button"
                    disabled={busy}
                    onClick={() => void perform(() => save(selection, null))}
                  >
                    {t("Remove employer check")}
                  </button>
                )}
              </div>
            </form>
          )}
        </section>
      ))}
    </div>
  );
}
