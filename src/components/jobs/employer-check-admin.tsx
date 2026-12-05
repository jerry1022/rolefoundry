"use client";

import { useState } from "react";
import { msg, useI18n } from "@/lib/i18n";
import { ApplicationError } from "@/modules/platform/errors";
import { employerPostingUrl, employerCheckAdminSchema } from "@/modules/jobs/employer-posting";
import { querySchema, type PublishedJob } from "@/modules/jobs/model";
import type { CatalogClient, EmployerPostingClient } from "@/modules/jobs/ports";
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
  const [selection, setSelection] = useState<Selection | null>(null);
  const [url, setUrl] = useState("");
  const [check, setCheck] = useState<z.infer<typeof employerCheckAdminSchema> | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function perform(action: () => Promise<void>) {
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

  async function open(next: Selection) {
    const value = await client.read(next.sourceLinkId);
    setSelection(next);
    setCheck(value);
    setUrl(value ? employerPostingUrl(value.posting) : "");
  }

  async function save(active: Selection, value: string | null) {
    const updated = await client.save(active.sourceLinkId, active.jobId, value);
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
      </form>
      {results?.length === 0 && <p role="status">{t("No published roles match these filters")}</p>}
      {results?.map((job) => (
        <section key={job.id} className="section-block">
          <h3>
            {job.title} · {job.company}
          </h3>
          {job.sources
            .filter((source) => !source.isDemo)
            .map((source) => (
              <button
                type="button"
                key={source.id}
                className="button secondary"
                disabled={busy}
                aria-pressed={selection?.sourceLinkId === source.id}
                onClick={() => void perform(() => open({ jobId: job.id, sourceLinkId: source.id }))}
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
