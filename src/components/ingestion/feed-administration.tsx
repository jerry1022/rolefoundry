"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { FeedAdminClient } from "@/modules/ingestion/ports";
import type {
  FeedSetting,
  FeedAutomation,
  FeedConfiguration,
  FeedRun,
  ApprovedFeedOption,
  PendingOpeningsPage,
} from "@/modules/ingestion/model";
import { msg, useI18n } from "@/lib/i18n";
import { ApplicationError } from "@/modules/platform/errors";
import {
  pendingOpeningsSectionId,
  pendingSourceOpeningsHref,
} from "@/modules/ingestion/review-link";
const runLabels = {
  queued: msg("Retrieval queued"),
  running: msg("Retrieval in progress"),
  succeeded: msg("Retrieval succeeded"),
  failed: msg("Retrieval failed"),
};

type OpeningFacets = NonNullable<PendingOpeningsPage["facets"]>;

function FeedActivity({
  settings,
  runs,
  pending,
  busy,
  openBatch,
}: {
  settings: FeedSetting[];
  runs: FeedRun[];
  pending: OpeningFacets | null | undefined;
  busy: boolean;
  openBatch: (id: string) => void;
}) {
  const { t, fmt, locale } = useI18n();
  const timestamp = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const sourceCounts = pending?.sourceCounts;
  const counts = new Map(sourceCounts?.entries.map((entry) => [entry.sourceId, entry]));
  const configured = new Map(settings.map((setting) => [setting.sourceId, setting]));
  const latest = new Map<string, FeedRun>();
  const reviewable = new Map<string, FeedRun>();
  for (const run of runs) {
    const setting = configured.get(run.sourceId);
    if (setting?.feedId !== run.feedId || setting.feedRevision !== run.feedRevision) continue;
    const previous = latest.get(run.sourceId);
    if (!previous || Date.parse(run.createdAt) > Date.parse(previous.createdAt))
      latest.set(run.sourceId, run);
    if (run.status === "succeeded" && run.batchId) {
      const previousBatch = reviewable.get(run.sourceId);
      if (!previousBatch || Date.parse(run.createdAt) > Date.parse(previousBatch.createdAt))
        reviewable.set(run.sourceId, run);
    }
  }

  return (
    <section className="panel section-block" aria-label={t("Crawler activity")}>
      <h3>{t("Crawler activity")}</h3>
      <p>
        {pending === undefined
          ? t("Checking the review queue…")
          : pending === null
            ? t("The review queue count is unavailable.")
            : t("{count} new openings waiting for review", { count: fmt.number(pending.total) })}
        {" · "}
        <a className="text-link" href={`#${pendingOpeningsSectionId}`}>
          {t("Open the review queue")}
        </a>
      </p>
      <ul className="detail-list">
        {settings
          .filter(({ feedId }) => feedId)
          .map((setting) => {
            const run = latest.get(setting.sourceId);
            const successful = reviewable.get(setting.sourceId);
            const batchId = setting.sourceStatus === "active" ? successful?.batchId : null;
            const retrieved = successful ? Date.parse(successful.createdAt) : NaN;
            const count = counts.get(setting.sourceId);
            const showCount =
              setting.kind === "jobs" &&
              setting.sourceStatus === "active" &&
              (count || sourceCounts?.complete);
            const created = run ? Date.parse(run.createdAt) : NaN;
            const schedule =
              setting.sourceStatus !== "active" || !setting.enabled
                ? t("Scheduled retrieval is off")
                : setting.manualPause
                  ? t("Retrieval paused for review")
                  : t("Scheduled retrieval enabled");
            return (
              <li key={setting.sourceId}>
                <strong>{setting.name}</strong>
                <p className="muted">
                  {schedule}
                  {setting.kind === "jobs" && (
                    <>
                      {" "}
                      ·{" "}
                      {setting.autoPublish
                        ? t("Automatic publication enabled")
                        : t("Manual publication review")}
                    </>
                  )}
                </p>
                {run ? (
                  <p>
                    {t(runLabels[run.status])}
                    {Number.isFinite(created) && (
                      <>
                        {" "}
                        · <time dateTime={run.createdAt}>{timestamp.format(created)}</time>
                      </>
                    )}
                    {run.errorCode && <> · {run.errorCode}</>}
                  </p>
                ) : (
                  <p className="muted">{t("No run in the recent history for this source.")}</p>
                )}
                {showCount && (
                  <p className="muted">
                    {t("{total} pending · {clear} unflagged", {
                      total: fmt.number(count?.total ?? 0),
                      clear: fmt.number(count?.clear ?? 0),
                    })}
                  </p>
                )}
                {batchId &&
                  successful &&
                  successful.id !== run?.id &&
                  Number.isFinite(retrieved) && (
                    <p className="muted">
                      {t("Last successful retrieval")} ·{" "}
                      <time dateTime={successful.createdAt}>{timestamp.format(retrieved)}</time>
                    </p>
                  )}
                <div className="button-row">
                  {setting.kind === "jobs" && setting.sourceStatus === "active" && (
                    <Link
                      className="text-link ingestion-source-review"
                      href={pendingSourceOpeningsHref(setting.sourceId)}
                      prefetch={false}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {t("Review openings from {name}", { name: setting.name })}
                      <span className="sr-only"> · {t("Opens in a new tab")}</span>
                    </Link>
                  )}
                  {batchId && (
                    <button
                      type="button"
                      className="button secondary"
                      disabled={busy}
                      onClick={() => openBatch(batchId)}
                    >
                      {t("Review latest fetched batch")}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
      </ul>
    </section>
  );
}

function FeedSettingsForm({
  setting,
  definitions,
  busy,
  save,
  fetchNow,
}: {
  setting: FeedSetting;
  definitions: ApprovedFeedOption[];
  busy: boolean;
  save: (input: FeedConfiguration) => Promise<void>;
  fetchNow: () => Promise<void>;
}) {
  const { t } = useI18n();
  const options = definitions.filter((feed) => feed.kind === setting.kind),
    [feedId, setFeedId] = useState(setting.feedId || options[0]?.id || ""),
    [enabled, setEnabled] = useState(setting.enabled),
    [minutes, setMinutes] = useState(setting.intervalMinutes),
    [resume, setResume] = useState(false),
    minimumMinutes = options.find((feed) => feed.id === feedId)?.minimumIntervalMinutes ?? 15,
    current = definitions.some(
      (feed) => feed.id === setting.feedId && feed.revision === setting.feedRevision,
    ),
    waiting =
      setting.manualPause ||
      (!!setting.pauseUntil && new Date(setting.pauseUntil).getTime() > Date.now());
  return (
    <form
      className="panel section-block"
      onSubmit={(event) => {
        event.preventDefault();
        void save({
          expectedRevision: setting.revision,
          feedId,
          enabled,
          intervalMinutes: minutes,
          resume,
        });
      }}
    >
      <h4>
        {setting.name} · {setting.kind}
      </h4>
      <p>
        {t("Source {status}. Next scheduled check: {time}.", {
          status: setting.sourceStatus,
          time: setting.nextFetchAt || t("not scheduled"),
        })}
      </p>
      {setting.manualPause && (
        <p className="notice">
          {t(
            "Automatic retrieval is paused for operator review. Reported provider wait: {wait} seconds. Earliest retry: {retry}.",
            {
              wait: setting.providerWait || t("unknown"),
              retry: setting.pauseUntil || t("requires review"),
            },
          )}
        </p>
      )}
      {setting.lastError && (
        <p>
          {t(
            "Last retrieval issue: {issue}. Published metadata is retained; availability may be uncertain.",
            { issue: setting.lastError },
          )}
        </p>
      )}
      {setting.feedId && !current && (
        <p className="notice">
          {t(
            "The approved feed definition changed or is unavailable. Review and save the current configuration before fetching.",
          )}
        </p>
      )}
      <fieldset
        className="profile-form-fields"
        disabled={busy || setting.sourceStatus !== "active"}
      >
        <label>
          {t("Approved feed for {name}", { name: setting.name })}
          <select
            className="text-input"
            aria-label={t("Approved feed for {name}", { name: setting.name })}
            required
            value={feedId}
            onChange={(event) => {
              const id = event.target.value;
              setFeedId(id);
              const minimum = options.find((feed) => feed.id === id)?.minimumIntervalMinutes ?? 15;
              setMinutes((value) => Math.max(value, minimum));
            }}
          >
            <option value="">{t("Select an approved feed")}</option>
            {options.map((feed) => (
              <option key={feed.id} value={feed.id}>
                {feed.id} · {feed.format}
              </option>
            ))}
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => setEnabled(event.target.checked)}
          />
          {t("Enable scheduled retrieval for {name}", { name: setting.name })}
        </label>
        <label>
          {t("Refresh interval for {name} (minutes)", { name: setting.name })}
          <input
            className="text-input"
            aria-label={t("Refresh interval for {name}", { name: setting.name })}
            type="number"
            min={minimumMinutes}
            max={10080}
            step={1}
            required
            value={minutes}
            onChange={(event) => setMinutes(event.target.valueAsNumber)}
          />
        </label>
        {setting.manualPause && (
          <label>
            <input
              type="checkbox"
              checked={resume}
              onChange={(event) => setResume(event.target.checked)}
            />
            {t("Resume after reviewing the provider wait for {name}", { name: setting.name })}
          </label>
        )}
        <p className="muted">
          {t(
            "Saving assigns this schedule to your administrator account. Revoked sources and inactive owners are skipped. A reported provider wait cannot be resumed early.",
          )}
        </p>
        <button className="button secondary" type="submit" disabled={!feedId}>
          {t("Save feed settings for {name}", { name: setting.name })}
        </button>
        <button
          className="button secondary"
          type="button"
          disabled={!setting.enabled || !current || waiting}
          onClick={() => void fetchNow()}
        >
          {t("Fetch approved feed for {name}", { name: setting.name })}
        </button>
      </fieldset>
    </form>
  );
}
/** Separate from retrieval settings: automation is an explicit owner decision per job source. */
function FeedAutomationForm({
  setting,
  busy,
  save,
}: {
  setting: FeedSetting;
  busy: boolean;
  save: (input: FeedAutomation) => Promise<void>;
}) {
  const { t } = useI18n();
  const [autoPublish, setAutoPublish] = useState(setting.autoPublish),
    [closeMissing, setCloseMissing] = useState(setting.closeMissing);
  return (
    <form
      className="panel section-block"
      onSubmit={(event) => {
        event.preventDefault();
        void save({ expectedRevision: setting.revision, autoPublish, closeMissing });
      }}
    >
      <h4>{t("Automation for {name}", { name: setting.name })}</h4>
      <fieldset
        className="profile-form-fields"
        disabled={busy || setting.sourceStatus !== "active"}
      >
        <label>
          <input
            type="checkbox"
            checked={autoPublish}
            onChange={(event) => setAutoPublish(event.target.checked)}
          />
          {t("Publish valid rows from {name} automatically", { name: setting.name })}
        </label>
        <label>
          <input
            type="checkbox"
            checked={closeMissing}
            onChange={(event) => setCloseMissing(event.target.checked)}
          />
          {t("Close postings that disappear from a complete {name} listing", {
            name: setting.name,
          })}
        </label>
        <p className="muted">
          {t(
            "Automatic decisions are recorded under your administrator account. Rows with blocking issues or possible duplicates still wait for review. Closing missing postings needs explicit closure enabled for the source, and is skipped when a listing is partial, empty or suspiciously smaller than before.",
          )}
        </p>
        <button className="button secondary" type="submit">
          {t("Save automation for {name}", { name: setting.name })}
        </button>
      </fieldset>
    </form>
  );
}
export function FeedAdministration({
  client,
  onOpenBatch,
  onSettingsChanged,
  readPendingOpenings,
  queueRevision,
  onDenied,
}: {
  client: FeedAdminClient;
  onOpenBatch: (id: string) => Promise<void>;
  onSettingsChanged: () => Promise<void>;
  readPendingOpenings: () => Promise<OpeningFacets | null>;
  queueRevision: number;
  onDenied: () => void;
}) {
  const { t } = useI18n();
  const [data, setData] = useState<{
      settings: FeedSetting[];
      definitions: ApprovedFeedOption[];
    } | null>(null),
    [runs, setRuns] = useState<FeedRun[]>([]),
    [active, setActive] = useState<FeedRun | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [polling, setPolling] = useState(true);
  const [showActivity, setShowActivity] = useState(false);
  const [countRefresh, setCountRefresh] = useState(0);
  const [pendingOpenings, setPendingOpenings] = useState<OpeningFacets | null>();
  useEffect(() => {
    if (!showActivity) return;
    let present = true;
    setPendingOpenings(undefined);
    void readPendingOpenings().then(
      (count) => {
        if (present) setPendingOpenings(count);
      },
      (error) => {
        if (!present) return;
        setPendingOpenings(null);
        if (error instanceof ApplicationError && [401, 403].includes(error.status)) onDenied();
      },
    );
    return () => {
      present = false;
    };
  }, [countRefresh, onDenied, queueRevision, readPendingOpenings, showActivity]);

  useEffect(() => {
    if (!showActivity) return;
    const refresh = () => setCountRefresh((count) => count + 1);
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [showActivity]);

  const lock = useRef(false),
    pending = useRef(new Map<string, string>()),
    epoch = useRef(0);
  function failed(error: unknown) {
    setError(
      error instanceof ApplicationError
        ? error.message
        : msg(
            "The feed request or refresh could not be completed. Refresh saved runs before retrying.",
          ),
    );
    if (error instanceof ApplicationError && [401, 403].includes(error.status)) onDenied();
  }
  useEffect(() => {
    let present = true;
    void Promise.all([client.settings(), client.list()])
      .then(([settings, runs]) => {
        if (present) {
          setData(settings);
          setRuns(runs);
        }
      })
      .catch((error) => {
        if (present) failed(error);
      });
    return () => {
      present = false;
      epoch.current++;
    };
  }, [client]);
  useEffect(() => {
    if (!active || !["queued", "running"].includes(active.status) || !polling) return;
    const id = active.id,
      opened = epoch.current;
    let present = true,
      count = 0,
      timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const next = await client.find(id);
        if (!present || epoch.current !== opened) return;
        setActive(next);
        setRuns((current) => current.map((run) => (run.id === id ? next : run)));
        count++;
        if (["queued", "running"].includes(next.status) && count < 60)
          timer = setTimeout(() => void poll(), 1000);
        else {
          setPolling(false);
          if (next.status === "succeeded") setCountRefresh((count) => count + 1);
          setData(await client.settings());
        }
      } catch (error) {
        if (present && epoch.current === opened) {
          setPolling(false);
          failed(error);
        }
      }
    }
    timer = setTimeout(() => void poll(), 1000);
    return () => {
      present = false;
      clearTimeout(timer);
    };
  }, [active?.id, active?.status, client, polling]);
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
  async function open(run: FeedRun) {
    epoch.current++;
    setActive(await client.find(run.id));
    setPolling(true);
  }
  return (
    <details
      className="panel section-block"
      aria-label={t("Approved feed administration")}
      onToggle={(event) => setShowActivity(event.currentTarget.open)}
    >
      <summary>{t("Approved remote feeds and schedules")}</summary>
      <p>
        {t(
          "Fetch only deployment-approved feeds. Retrieved data becomes a review batch. Rows are published, and missing postings closed, only for job sources whose owner enables automation; otherwise every row waits for review.",
        )}
      </p>
      {error && (
        <p className="notice" role="alert">
          {t(error)}
        </p>
      )}
      {!data && <p role="status">{t("Loading feed settings…")}</p>}
      {data && !data.definitions.length && (
        <p>
          {t(
            "No approved feeds are available on this deployment. An operator must register an authorized feed before retrieval can be enabled.",
          )}
        </p>
      )}
      <button
        className="button secondary"
        disabled={busy}
        onClick={() =>
          void perform(async () => {
            setCountRefresh((count) => count + 1);
            const [settings, latestRuns] = await Promise.all([client.settings(), client.list()]);
            setData(settings);
            setRuns(latestRuns);
          })
        }
      >
        {t("Refresh approved feeds and runs")}
      </button>
      {data && (
        <FeedActivity
          settings={data.settings}
          runs={runs}
          pending={pendingOpenings}
          busy={busy}
          openBatch={(id) => void perform(() => onOpenBatch(id))}
        />
      )}
      {data?.settings.map((setting) => (
        <div key={setting.sourceId}>
          <FeedSettingsForm
            key={`${setting.sourceId}:${setting.revision}:${setting.manualPause}:${setting.pauseUntil}`}
            setting={setting}
            definitions={data.definitions}
            busy={busy}
            save={(input) =>
              perform(async () => {
                await client.configure(setting.sourceId, input);
                setData(await client.settings());
                await onSettingsChanged();
              })
            }
            fetchNow={() =>
              perform(async () => {
                const identity = `${setting.sourceId}:${setting.revision}`;
                let key = pending.current.get(identity);
                if (!key) {
                  key = crypto.randomUUID();
                  pending.current.set(identity, key);
                }
                const run = await client.request(setting.sourceId, key);
                pending.current.delete(identity);
                await open(run);
                setRuns(await client.list());
                setData(await client.settings());
              })
            }
          />
          {setting.kind === "jobs" && setting.revision > 0 && (
            <FeedAutomationForm
              key={`${setting.sourceId}:${setting.revision}:automation`}
              setting={setting}
              busy={busy}
              save={(input) =>
                perform(async () => {
                  await client.automate(setting.sourceId, input);
                  setData(await client.settings());
                  await onSettingsChanged();
                })
              }
            />
          )}
        </div>
      ))}
      <h3>{t("Recent feed runs")}</h3>
      {!runs.length && <p>{t("No retrieval runs yet.")}</p>}
      {runs.map((run) => (
        <article className="section-block" key={run.id}>
          <strong>{run.feedId}</strong>
          <p>
            {run.status} · {run.createdAt}
            {run.errorCode ? ` · ${run.errorCode}` : ""}
          </p>
          <button
            className="button secondary"
            disabled={busy}
            onClick={() => void perform(() => open(run))}
          >
            {t("Inspect feed run {id}", { id: run.id })}
          </button>
          {run.batchId && (
            <button
              className="button secondary"
              disabled={busy}
              onClick={() => void perform(() => onOpenBatch(run.batchId!))}
            >
              {t("Open fetched batch {id}", { id: run.id })}
            </button>
          )}
        </article>
      ))}
      {active && (
        <section className="panel section-block" aria-label={t("Selected feed run")}>
          <h3>{t("Selected feed run")}</h3>
          <p role="status">
            {active.status} · {active.feedId}
          </p>
          {active.errorCode && <p>{t("Retrieval issue: {code}", { code: active.errorCode })}</p>}
          {!polling && ["queued", "running"].includes(active.status) && (
            <p>{t("Automatic checking paused. Inspect the run to resume.")}</p>
          )}
          {active.batchId && (
            <button
              className="button"
              disabled={busy}
              onClick={() => void perform(() => onOpenBatch(active.batchId!))}
            >
              {t("Review fetched batch")}
            </button>
          )}
        </section>
      )}
    </details>
  );
}
