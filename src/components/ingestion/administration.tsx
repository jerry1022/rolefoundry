"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { ImportAdminClient, FeedAdminClient } from "@/modules/ingestion/ports";
import {
  ingestionLimits,
  type ImportBatch,
  type ImportBatchSummary,
  type ImportFormat,
  type ImportReview,
  type ImportSetting,
} from "@/modules/ingestion/model";
import { msg, useI18n } from "@/lib/i18n";
import { ApplicationError } from "@/modules/platform/errors";
import { importReviewFromSearch } from "@/modules/ingestion/review-link";
import { FeedAdministration } from "./feed-administration";
import { JobSourceRegistration } from "./source-registration";
import { EditorialDraftWorkspace } from "./editorial-draft-file";
import { ImportReviewPanel } from "./review-panel";
import { PendingOpeningQueue } from "./pending-opening-queue";
function SourceSettings({
  source,
  busy,
  save,
}: {
  source: ImportSetting;
  busy: boolean;
  save: (enabled: boolean, closure: boolean) => Promise<void>;
}) {
  const { t } = useI18n();
  const [enabled, setEnabled] = useState(source.uploadsEnabled),
    [closure, setClosure] = useState(source.allowClosure);
  return (
    <form
      className="panel"
      onSubmit={(event) => {
        event.preventDefault();
        void save(enabled, closure);
      }}
    >
      <h3>
        {source.name} · {source.kind}
      </h3>
      <p>
        {source.sourceStatus} ·{" "}
        {t("allowed hosts: {hosts}", { hosts: source.allowedHosts.join(", ") })}
      </p>
      <p>{t("Permitted fields: {fields}", { fields: source.permittedFields.join(", ") })}</p>
      <fieldset disabled={busy}>
        <label>
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => setEnabled(event.target.checked)}
          />
          {t("Enable authorized uploads for {name}", { name: source.name })}
        </label>
        <label>
          <input
            type="checkbox"
            checked={closure}
            onChange={(event) => setClosure(event.target.checked)}
          />
          {t("Allow explicit closure for {name}", { name: source.name })}
        </label>
        <button className="button secondary" type="submit">
          {t("Save settings for {name}", { name: source.name })}
        </button>
      </fieldset>
    </form>
  );
}
export function ImportAdministration({
  client,
  feedClient,
  isAdmin,
}: {
  client: ImportAdminClient;
  feedClient: FeedAdminClient;
  isAdmin: () => Promise<boolean>;
}) {
  const { t } = useI18n();
  const [access, setAccess] = useState<"checking" | "allowed" | "denied">("checking"),
    [sources, setSources] = useState<ImportSetting[]>([]),
    [history, setHistory] = useState<{
      data: ImportBatchSummary[];
      nextCursor: string | null;
    } | null>(null),
    [sourceId, setSourceId] = useState(""),
    [batchId, setBatchId] = useState(""),
    [format, setFormat] = useState<ImportFormat>("json"),
    [content, setContent] = useState(""),
    [batch, setBatch] = useState<ImportBatch | null>(null),
    [review, setReview] = useState<ImportReview | null>(null),
    [linkedReviewId, setLinkedReviewId] = useState<string | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [polling, setPolling] = useState(true);
  const batchRegion = useRef<HTMLElement>(null);
  const focusBatch = useRef<string | null>(null);
  useEffect(() => {
    if (!batch || focusBatch.current !== batch.id) return;
    focusBatch.current = null;
    batchRegion.current?.focus();
  }, [batch]);
  const lock = useRef(false),
    epoch = useRef(0),
    pending = useRef<{ payload: string; key: string } | null>(null);
  const linkedEditor = useRef<HTMLDivElement>(null);
  const openedFromLink = !!review && review.id === linkedReviewId;
  const denied = useCallback(() => {
    epoch.current++;
    setAccess("denied");
    setSources([]);
    setHistory(null);
    setBatch(null);
    setReview(null);
    setLinkedReviewId(null);
    setContent("");
  }, []);
  const [queueRevision, setQueueRevision] = useState(0);
  const readPendingOpenings = useCallback(async () => {
    const page = await client.pendingOpenings({ location: "" });
    return page.facets ?? null;
  }, [client]);
  function failed(error: unknown) {
    setError(
      error instanceof ApplicationError
        ? error.message
        : msg("The import workspace is temporarily unavailable. Your upload draft is still here."),
    );
    if (error instanceof ApplicationError && [401, 403].includes(error.status)) denied();
  }
  useEffect(() => {
    let present = true;
    void isAdmin()
      .then(async (allowed) => {
        if (!present) return;
        if (!allowed) {
          setAccess("denied");
          return;
        }
        const [settings, batches] = await Promise.all([client.settings(), client.list()]);
        if (present) {
          setSources(settings);
          setHistory(batches);
          setAccess("allowed");
        }
        const params = new URLSearchParams(window.location.search);
        if (!present || !params.has("review")) return;
        const id = importReviewFromSearch(params);
        if (!id) {
          setError(msg("This publication review link is invalid."));
          return;
        }
        const stamp = epoch.current;
        const linked = await client.review(id);
        if (present && stamp === epoch.current) {
          setLinkedReviewId(id);
          setReview(linked);
        }
      })
      .catch((error) => {
        if (present) failed(error);
      });
    return () => {
      present = false;
      epoch.current++;
    };
  }, [client, isAdmin]);
  useEffect(() => {
    if (!openedFromLink) return;
    linkedEditor.current?.focus({ preventScroll: true });
    linkedEditor.current?.scrollIntoView({ block: "start" });
  }, [openedFromLink]);
  useEffect(() => {
    if (!batch || !["queued", "running"].includes(batch.status) || !polling || access !== "allowed")
      return;
    const id = batch.id,
      opened = epoch.current;
    let present = true,
      count = 0,
      timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const next = await client.find(id);
        if (!present || opened !== epoch.current) return;
        setBatch((current) =>
          current?.id === id && next.revision >= current.revision ? next : current,
        );
        count++;
        if (["queued", "running"].includes(next.status) && count < 60)
          timer = setTimeout(() => void poll(), 1000);
        else {
          setPolling(false);
          setHistory(await client.list());
        }
      } catch (error) {
        if (present && opened === epoch.current) {
          failed(error);
          setPolling(false);
        }
      }
    }
    timer = setTimeout(() => void poll(), 1000);
    return () => {
      present = false;
      clearTimeout(timer);
    };
  }, [batch?.id, batch?.status, client, polling, access]);
  async function perform(work: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (error) {
      failed(error);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function open(id: string, focus = false) {
    epoch.current++;
    const next = await client.find(id);
    if (focus) focusBatch.current = next.id;
    setReview(null);
    setBatch(next);
    setPolling(true);
  }
  async function submit() {
    if (new TextEncoder().encode(content).byteLength > ingestionLimits.bytes) {
      setError(msg("The import exceeds 2 MiB. Split it into smaller batches."));
      return;
    }
    const input = { sourceId, batchId, format, content },
      payload = JSON.stringify(input);
    if (pending.current?.payload !== payload)
      pending.current = { payload, key: crypto.randomUUID() };
    const result = await client.submit(input, pending.current.key);
    pending.current = null;
    await open(result.id);
    setHistory(await client.list());
  }
  const selected = sources.find((source) => source.id === sourceId);
  const reviewPanel = review && (
    <ImportReviewPanel
      key={`${review.id}:${review.previewId}`}
      initial={review}
      client={client}
      onDenied={denied}
      onChanged={async () => {
        setQueueRevision((revision) => revision + 1);
        if (batch) {
          const next = await client.find(batch.id);
          setBatch((current) =>
            current?.id === next.id && next.revision >= current.revision ? next : current,
          );
        }
        setHistory(await client.list());
      }}
    />
  );
  return (
    <section
      className="section-block ingestion-workspace"
      aria-label={t("Source import administration")}
      style={{ overflowWrap: "anywhere", minWidth: 0 }}
    >
      <h2>{t("Source imports and publication review")}</h2>
      <p className="muted">
        {t(
          "Upload authorized job or course metadata, inspect the proposed changes and record a publication decision. Uploads never publish automatically.",
        )}
      </p>
      {error && (
        <div className="notice" role="alert">
          {t(error)}
          <button className="button secondary" onClick={() => window.location.reload()}>
            {t("Reload import workspace")}
          </button>
        </div>
      )}
      {access === "checking" && <p role="status">{t("Checking administrator access…")}</p>}
      {access === "denied" && (
        <p className="panel">
          {t("Administrator access is required.")}{" "}
          <Link href="/account/">{t("Open account and privacy")}</Link>
        </p>
      )}
      {access === "allowed" && (
        <EditorialDraftWorkspace>
          {openedFromLink && (
            <div id="publication-review" ref={linkedEditor} tabIndex={-1}>
              {reviewPanel}
            </div>
          )}
          <FeedAdministration
            client={feedClient}
            readPendingOpenings={readPendingOpenings}
            queueRevision={queueRevision}
            onDenied={denied}
            onOpenBatch={(id) => perform(() => open(id, true))}
            onSettingsChanged={async () => setSources(await client.settings())}
          />
          <JobSourceRegistration
            busy={busy}
            register={(policy) =>
              perform(async () => {
                const registered = await client.registerJobSource(policy);
                setSources(await client.settings());
                setSourceId(registered.id);
              })
            }
          />
          <details>
            <summary>
              {t("Authorized source settings ({count})", { count: sources.length })}
            </summary>
            {!sources.length && (
              <p>
                {t(
                  "No authorized sources are configured. Create and review a source policy before enabling uploads.",
                )}
              </p>
            )}
            {sources.map((source) => (
              <SourceSettings
                key={`${source.id}:${source.revision}`}
                source={source}
                busy={busy}
                save={(enabled, closure) =>
                  perform(async () => {
                    await client.configure(source.id, {
                      expectedRevision: source.revision,
                      uploadsEnabled: enabled,
                      allowClosure: closure,
                    });
                    setSources(await client.settings());
                  })
                }
              />
            ))}
          </details>
          <PendingOpeningQueue
            client={client}
            sources={sources}
            onDenied={denied}
            onChanged={async () => {
              setQueueRevision((revision) => revision + 1);
              setHistory(await client.list());
            }}
          />
          <form
            className="panel section-block"
            onSubmit={(event) => {
              event.preventDefault();
              void perform(submit);
            }}
          >
            <h3>{t("Upload a source batch")}</h3>
            <p>
              {t(
                "Up to 100 records and 2 MiB. Keep a stable batch identifier when retrying the same file. Missing fields preserve curated values; explicit null clears a field.",
              )}
            </p>
            <fieldset className="profile-form-fields" disabled={busy}>
              <label>
                {t("Authorized source")}
                <select
                  className="text-input"
                  aria-label={t("Import source")}
                  required
                  value={sourceId}
                  onChange={(event) => setSourceId(event.target.value)}
                >
                  <option value="">{t("Choose an enabled source")}</option>
                  {sources
                    .filter((source) => source.status === "active")
                    .map((source) => (
                      <option key={source.id} value={source.id}>
                        {source.name} · {source.kind}
                      </option>
                    ))}
                </select>
              </label>
              {selected && (
                <p>
                  {t("Permitted fields: {fields}. Original links must use {hosts}.", {
                    fields: selected.permittedFields.join(", "),
                    hosts: selected.allowedHosts.join(", "),
                  })}
                </p>
              )}
              <label>
                {t("Batch identifier")}
                <input
                  className="text-input"
                  aria-label={t("Import batch identifier")}
                  maxLength={120}
                  required
                  value={batchId}
                  onChange={(event) => setBatchId(event.target.value)}
                />
              </label>
              <label>
                {t("File format")}
                <select
                  className="text-input"
                  aria-label={t("Import format")}
                  value={format}
                  onChange={(event) => setFormat(event.target.value as ImportFormat)}
                >
                  <option value="json">JSON</option>
                  <option value="csv">CSV</option>
                </select>
              </label>
              <label>
                {t("Choose a local import file")}
                <input
                  type="file"
                  aria-label={t("Import file")}
                  accept=".json,.csv,application/json,text/csv"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (!file) return;
                    void perform(async () => {
                      if (file.size > ingestionLimits.bytes)
                        throw new ApplicationError(
                          "RF_TOO_LARGE",
                          413,
                          msg("Choose a file no larger than 2 MiB."),
                        );
                      const text = await file.text();
                      if (new TextEncoder().encode(text).byteLength > ingestionLimits.bytes)
                        throw new ApplicationError(
                          "RF_TOO_LARGE",
                          413,
                          msg("The decoded file exceeds 2 MiB."),
                        );
                      setContent(text);
                      setFormat(file.name.toLowerCase().endsWith(".csv") ? "csv" : "json");
                    });
                  }}
                />
              </label>
              <label>
                {t("Import content")}
                <textarea
                  className="text-input"
                  aria-label={t("Import content")}
                  rows={8}
                  required
                  value={content}
                  onChange={(event) => setContent(event.target.value)}
                />
              </label>
              <details>
                <summary>{t("File structure")}</summary>
                <p>
                  {t(
                    "JSON uses a records array. Each record has externalId, url, state (active or closed) and fields containing only permitted metadata. CSV uses externalId,url,state and permitted metadata columns; structured cells contain JSON. A blank CSV cell means missing, and null means an explicit clear.",
                  )}
                </p>
                <pre style={{ whiteSpace: "pre-wrap" }}>
                  {
                    '{"records":[{"externalId":"source-record-1","url":"https://your-approved-host.example/role/1","state":"active","fields":{"title":"AI engineer"}}]}'
                  }
                </pre>
              </details>
              <button
                className="button"
                type="submit"
                disabled={!selected || selected.status !== "active"}
              >
                {t("Queue import for review")}
              </button>
            </fieldset>
          </form>
          <details className="panel section-block" open={!batch}>
            <summary>{t("Import batch history")}</summary>
            <button
              className="button secondary"
              disabled={busy}
              onClick={() =>
                void perform(async () => {
                  setHistory(await client.list());
                  setSources(await client.settings());
                })
              }
            >
              {t("Refresh batches and settings")}
            </button>
            {history?.data.length === 0 && <p>{t("No batches yet.")}</p>}
            {history?.data.map((item) => (
              <article className="section-block" key={item.id}>
                <strong>{item.batchId}</strong>
                <p>
                  {item.status} ·{" "}
                  {t("{total} records · {rejected} rejected", {
                    total: item.total,
                    rejected: item.rejectedCount,
                  })}{" "}
                  · {item.createdAt}
                </p>
                <button
                  className="button secondary"
                  disabled={busy}
                  onClick={() => void perform(() => open(item.id))}
                >
                  {t("Open batch {id}", { id: item.batchId })}
                </button>
              </article>
            ))}
            {history?.nextCursor && (
              <button
                className="button secondary"
                disabled={busy}
                onClick={() =>
                  void perform(async () => {
                    const next = await client.list(history.nextCursor!);
                    setHistory({ ...next, data: [...history.data, ...next.data] });
                  })
                }
              >
                {t("Load older import batches")}
              </button>
            )}
          </details>
          {batch && (
            <section
              ref={batchRegion}
              tabIndex={-1}
              className="panel section-block"
              aria-label={t("Selected import batch")}
            >
              <h3>{t("Batch {id}", { id: batch.batchId })}</h3>
              <p role="status">
                {batch.status} ·{" "}
                {t("{total} records · {items} review items · {rejected} rejected", {
                  total: batch.total,
                  items: batch.items.length,
                  rejected: batch.rejected.length,
                })}
              </p>
              {!batch.sourceCurrent && (
                <p className="notice">
                  {t("Source permissions or settings changed after submission.")}
                </p>
              )}
              {batch.errorCode && (
                <p className="notice">
                  {t(
                    "Processing stopped: {code}. Review source settings before creating a new batch.",
                    { code: batch.errorCode },
                  )}
                </p>
              )}
              <button
                className="button secondary"
                disabled={busy}
                onClick={() =>
                  void perform(async () => {
                    const next = await client.find(batch.id);
                    setBatch(next);
                    setPolling(true);
                  })
                }
              >
                {t("Refresh selected batch")}
              </button>
              {!polling && ["queued", "running"].includes(batch.status) && (
                <p>{t("Automatic polling paused. Refresh to resume checking.")}</p>
              )}
              {!!batch.rejected.length && (
                <div>
                  <h4>{t("Rejected input rows")}</h4>
                  <ul>
                    {batch.rejected.map((row) => (
                      <li key={row.position}>
                        {t("Row {position} · {id}:", {
                          position: row.position,
                          id: row.externalId || t("unidentified"),
                        })}{" "}
                        {row.issues.map((issue) => `${issue.code} (${issue.field})`).join(", ")}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {batch.items.map((item) => (
                <article className="section-block" key={item.id}>
                  <strong>
                    {t("Row {position}: {id}", {
                      position: item.normalized.position,
                      id: item.normalized.externalId,
                    })}
                  </strong>
                  <p>
                    {item.state} · {item.normalized.disposition} ·{" "}
                    {t("{count} changes", { count: item.normalized.changes.length })}
                  </p>
                  <button
                    className="button secondary"
                    disabled={busy}
                    onClick={() =>
                      void perform(async () => {
                        setReview(await client.review(item.id));
                      })
                    }
                  >
                    {t("Review row {position}", { position: item.normalized.position })}
                  </button>
                </article>
              ))}
            </section>
          )}
          {!openedFromLink && reviewPanel}
        </EditorialDraftWorkspace>
      )}
    </section>
  );
}
