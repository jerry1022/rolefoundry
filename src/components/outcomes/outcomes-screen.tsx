"use client";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import Link from "next/link";
import { msg, useI18n } from "@/lib/i18n";
import { ApplicationError } from "@/modules/platform/errors";
import { PageHeading } from "../ui/page-heading";
import type { OutcomeClient } from "@/modules/outcomes/ports";
import type { ApplicationClient } from "@/modules/applications/ports";
import type { ResumeChoicePage } from "@/modules/applications/model";
import {
  applicationChannels,
  minimumOutcomeSample,
  summarizeOutcomes,
  type OutcomePage,
  type OutcomeRow,
  type OutcomeAttribution,
  type Cohort,
} from "@/modules/outcomes/analytics";
import "./outcomes.css";
import { ReviewPeriod } from "./review-period";
import { outcomesInPeriod, type OutcomePeriod } from "@/modules/outcomes/review-period";
const channelLabels = {
  unknown: msg("Channel not recorded"),
  company: msg("Company careers site"),
  "job-board": msg("Job board"),
  referral: msg("Referral"),
  recruiter: msg("Recruiter"),
  event: msg("Career event"),
  other: msg("Other channel"),
};
const recordFilters = {
  all: msg("All retained applications"),
  applied: msg("Applied in this review period"),
  unknown: msg("Reply status not recorded"),
  "not-yet": msg("No reply yet"),
};
type RecordFilter = keyof typeof recordFilters;
const replyLabels = {
  unknown: msg("Reply status not recorded"),
  received: msg("I received a reply"),
  "not-yet": msg("No reply yet"),
};

export function OutcomesScreen({
  client,
  applications,
}: {
  client: OutcomeClient;
  applications: ApplicationClient;
}) {
  const { t } = useI18n();
  const [page, setPage] = useState<OutcomePage | null>(null),
    [selected, setSelected] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [choices, setChoices] = useState<ResumeChoicePage>({ data: [], nextCursor: null });
  const [period, setPeriod] = useState<OutcomePeriod | null>(null);
  const [recordFilter, setRecordFilter] = useState<RecordFilter>("all");
  const recordHeading = useRef<HTMLHeadingElement>(null);
  const live = useRef(true),
    generation = useRef(0),
    locked = useRef(false),
    owner = useRef<string | null>(null);
  const fail = useCallback((e: unknown) => {
    if (!live.current) return;
    if (e instanceof ApplicationError && [401, 403].includes(e.status)) {
      setPage(null);
      setSelected(null);
      setChoices({ data: [], nextCursor: null });
      setPeriod(null);
      setRecordFilter("all");
      owner.current = null;
    }
    setError(
      e instanceof ApplicationError
        ? e.message
        : msg("The tracker is temporarily unavailable. Retry without changing your draft."),
    );
  }, []);
  const accept = useCallback((value: OutcomePage) => {
    if (owner.current && owner.current !== value.ownerId) {
      setSelected(null);
      setChoices({ data: [], nextCursor: null });
      setPeriod(null);
      setRecordFilter("all");
    }
    owner.current = value.ownerId;
    setPage(value);
    setError("");
  }, []);
  const load = useCallback(async () => {
    if (locked.current) return;
    const stamp = ++generation.current;
    try {
      const result = await client.list();
      if (!live.current || stamp !== generation.current) return;
      accept(result);
      const refs = await applications.resumeChoices();
      if (live.current && stamp === generation.current) setChoices(refs);
    } catch (e) {
      if (stamp === generation.current) fail(e);
    }
  }, [client, applications, accept, fail]);
  useEffect(() => {
    live.current = true;
    void load();
    const focus = () => void load();
    window.addEventListener("focus", focus);
    return () => {
      live.current = false;
      generation.current++;
      window.removeEventListener("focus", focus);
    };
  }, [load]);
  async function mutate(task: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    generation.current++;
    setBusy(true);
    try {
      await task();
    } catch (e) {
      fail(e);
    } finally {
      locked.current = false;
      if (live.current) setBusy(false);
    }
  }
  const review = page ? outcomesInPeriod(page.data, period) : null;
  const totals = review ? summarizeOutcomes(review.data) : null;
  const record = page?.data.find((x) => x.id === selected);
  const visibleRecords =
    recordFilter === "all"
      ? (page?.data ?? [])
      : (review?.data ?? []).filter(
          (row) =>
            row.appliedAt !== null &&
            (recordFilter === "applied" || row.attribution.reply === recordFilter),
        );
  function rate(n: number, d: number) {
    return d < minimumOutcomeSample
      ? `${n} / ${d} · ${t("Insufficient sample (fewer than 10)")}`
      : `${n} / ${d} (${Math.round((n / d) * 100)}%)`;
  }
  function metric(row: Cohort) {
    return (
      <>
        <td>{row.total}</td>
        <td>{rate(row.replies, row.replyKnown)}</td>
        <td>{rate(row.interviews, row.total)}</td>
        <td>{rate(row.offers, row.total)}</td>
      </>
    );
  }
  return (
    <div className="outcomes-workspace">
      <PageHeading
        eyebrow={t("Applications")}
        title={t("Application outcomes")}
        description={t(
          "See what happened after your recorded applications, using your own reported history.",
        )}
        action={
          <Link className="button secondary" href="/applications/">
            {t("Applications")}
          </Link>
        }
      />
      <p className="notice">
        {t(
          "Counts describe retained application cycles. They do not predict hiring or prove that a channel or resume caused an outcome.",
        )}
      </p>
      {error && (
        <p role="alert" className="notice">
          {t(error)} <Link href="/account/">{t("Account & privacy")}</Link>
        </p>
      )}
      <button className="button secondary" disabled={busy} onClick={() => void load()}>
        {t("Refresh")}
      </button>
      {totals && (
        <>
          <ReviewPeriod key={page!.ownerId} period={period} onChange={setPeriod} />
          <p className="muted">
            {t(
              "Outside this review period: {outside}. Unusable Applied dates: {invalid}. These records are excluded from the statistics.",
              { outside: review!.outsidePeriod, invalid: review!.invalidDates },
            )}
          </p>
          {totals.summary.total === 0 && (
            <p>
              {t(
                "No recorded applications in this review period. Try a wider range or review your application records.",
              )}
            </p>
          )}
          <section className="outcome-metrics" aria-label={t("Recorded milestones")}>
            {[
              [t("Recorded applications"), totals.summary.total],
              [t("Reported replies"), totals.summary.replies],
              [t("Reported interviews after applying"), totals.summary.interviews],
              [t("Reported offers after applying"), totals.summary.offers],
            ].map(([label, count]) => (
              <article className="panel" key={label}>
                <p className="muted">{label}</p>
                <strong>{count}</strong>
              </article>
            ))}
          </section>
          <p className="muted">
            {t(
              "No Applied event: {n} excluded. Missing milestones are unrecorded, not rejections.",
              { n: totals.excluded },
            )}
          </p>
          <p>
            {t(
              "Reply denominator: {n} applications with a reply status entered. Interview and offer denominators use all recorded Applied cycles.",
              { n: totals.summary.replyKnown },
            )}
          </p>
          <p className="muted">
            {t(
              "Rates are hidden below 10 records. Cohorts have different dates and follow-up time; comparisons are descriptive only.",
            )}
          </p>
          <section className="panel outcome-comparison">
            <h2>{t("Compare reported channels")}</h2>
            <div
              className="outcome-table"
              role="region"
              aria-label={t("Compare reported channels")}
              tabIndex={0}
            >
              <table>
                <thead>
                  <tr>
                    <th>{t("Channel")}</th>
                    <th>{t("Recorded applications")}</th>
                    <th>{t("Reply rate (known status)")}</th>
                    <th>{t("Interview rate")}</th>
                    <th>{t("Offer rate")}</th>
                  </tr>
                </thead>
                <tbody>
                  {totals.channels
                    .filter((c) => c.total)
                    .map((row) => (
                      <tr key={row.channel}>
                        <th>{t(channelLabels[row.channel])}</th>
                        {metric(row)}
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="panel outcome-comparison">
            <h2>{t("Compare submitted resume versions")}</h2>
            <p className="muted">
              {t(
                "Only versions you explicitly identify as used are grouped. The current tracker resume is not assumed to be submitted.",
              )}
            </p>
            <div
              className="outcome-table"
              role="region"
              aria-label={t("Compare submitted resume versions")}
              tabIndex={0}
            >
              <table>
                <thead>
                  <tr>
                    <th>{t("Confirmed resume version")}</th>
                    <th>{t("Recorded applications")}</th>
                    <th>{t("Reply rate (known status)")}</th>
                    <th>{t("Interview rate")}</th>
                    <th>{t("Offer rate")}</th>
                  </tr>
                </thead>
                <tbody>
                  {totals.resumes.map((row) => (
                    <tr key={row.id ?? "unknown"}>
                      <th>
                        {row.resume
                          ? `${row.resume.filename} · v${row.resume.version}`
                          : t("Submitted version not recorded")}
                      </th>
                      {metric(row)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="panel outcome-comparison">
            <h2>{t("Record application context")}</h2>
            <p>
              {t(
                "Edit the channel, reply status and resume you actually used. All entries are your own report.",
              )}
            </p>
            <div className="outcome-record-filter">
              <label htmlFor="outcome-record-filter">{t("Filter application records")}</label>
              <select
                id="outcome-record-filter"
                className="text-input"
                value={recordFilter}
                aria-describedby="outcome-record-filter-help"
                onChange={(event) => setRecordFilter(event.target.value as RecordFilter)}
              >
                {Object.entries(recordFilters).map(([value, label]) => (
                  <option key={value} value={value}>
                    {t(label)}
                  </option>
                ))}
              </select>
            </div>
            <p id="outcome-record-filter-help" className="muted">
              {t("Reply filters use the selected review dates.")}
            </p>
            <p className="muted" role="status">
              {visibleRecords.length
                ? t("Application records shown: {count}", { count: visibleRecords.length })
                : t("No application records match this filter.")}
            </p>
            <div className="outcome-records">
              {visibleRecords.map((row) => (
                <button
                  className="button secondary"
                  type="button"
                  key={row.id}
                  disabled={busy}
                  aria-labelledby={`outcome-record-${row.id}`}
                  aria-describedby={`outcome-reply-${row.id}`}
                  aria-expanded={record?.id === row.id}
                  aria-controls={record?.id === row.id ? "outcome-context-editor" : undefined}
                  onClick={() => {
                    if (record?.id === row.id) {
                      recordHeading.current?.focus();
                      return;
                    }
                    setSelected(row.id);
                  }}
                >
                  <span id={`outcome-record-${row.id}`}>
                    {row.title} · {row.company} · {t("Cycle {n}", { n: row.cycle })}
                  </span>{" "}
                  ·{" "}
                  <span id={`outcome-reply-${row.id}`}>
                    {t(replyLabels[row.attribution.reply])}
                  </span>
                </button>
              ))}
            </div>
          </section>
          {record && (
            <OutcomeEditor
              key={record.id}
              record={record}
              heading={recordHeading}
              choices={choices}
              busy={busy}
              more={() =>
                void mutate(async () => {
                  const next = await applications.resumeChoices(choices.nextCursor!);
                  setChoices((current) => ({
                    data: [...current.data, ...next.data],
                    nextCursor: next.nextCursor,
                  }));
                })
              }
              save={async (input) => {
                let ok = false;
                await mutate(async () => {
                  const result = await client.edit(record.id, input);
                  if (result.ownerId !== owner.current) {
                    setPage(null);
                    setSelected(null);
                    throw new ApplicationError(
                      "RF_UNAUTHORIZED",
                      401,
                      msg("Your account changed. Refresh the private tracker."),
                    );
                  }
                  if (live.current) {
                    accept(result);
                    ok = true;
                  }
                });
                return ok;
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
function OutcomeEditor({
  record,
  heading,
  choices,
  busy,
  more,
  save,
}: {
  record: OutcomeRow;
  heading: RefObject<HTMLHeadingElement | null>;
  choices: ResumeChoicePage;
  busy: boolean;
  more: () => void;
  save: (value: OutcomeAttribution) => Promise<boolean>;
}) {
  const { t } = useI18n();
  useEffect(() => heading.current?.focus(), [heading]);
  const [draft, setDraft] = useState(record.attribution),
    [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (!dirty) setDraft(record.attribution);
  }, [record.attribution, dirty]);
  const change = (input: Partial<OutcomeAttribution>) => {
    setDraft((current) => ({ ...current, ...input }));
    setDirty(true);
  };
  const options: { id: string; version: number; filename: string }[] = [...choices.data];
  if (record.resume && !options.some((r) => r.id === record.resume!.id))
    options.unshift(record.resume);
  return (
    <section
      id="outcome-context-editor"
      className="panel outcome-editor"
      aria-labelledby="outcome-context-heading"
    >
      <h2 id="outcome-context-heading" ref={heading} tabIndex={-1}>
        {record.title}
      </h2>
      <Link
        href={`/applications/?application=${record.id}`}
        target="_blank"
        rel="noopener noreferrer"
        prefetch={false}
        className="text-link"
      >
        {t("Open this application")}
        <span className="sr-only"> · {t("Opens in a new tab")}</span>
      </Link>
      {draft.expectedRevision !== record.attribution.expectedRevision && (
        <p className="notice">
          {t("This record changed. Your unsaved draft is retained.")}{" "}
          <button
            className="button secondary"
            disabled={busy}
            onClick={() => {
              setDraft(record.attribution);
              setDirty(false);
            }}
          >
            {t("Load latest saved fields")}
          </button>
        </p>
      )}
      <label>
        {t("Channel")}
        <select
          aria-label={t("Channel")}
          value={draft.channel}
          disabled={busy}
          onChange={(e) => change({ channel: e.target.value as OutcomeAttribution["channel"] })}
        >
          {applicationChannels.map((c) => (
            <option key={c} value={c}>
              {t(channelLabels[c])}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("Reply status")}
        <select
          aria-label={t("Reply status")}
          value={draft.reply}
          disabled={busy}
          onChange={(e) => change({ reply: e.target.value as OutcomeAttribution["reply"] })}
        >
          {Object.entries(replyLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {t(label)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("Resume version actually used")}
        <select
          aria-label={t("Resume version actually used")}
          value={draft.resumeVersionId ?? ""}
          disabled={busy}
          onChange={(e) => change({ resumeVersionId: e.target.value || null })}
        >
          <option value="">{t("Submitted version not recorded")}</option>
          {options.map((r) => (
            <option key={r.id} value={r.id}>
              {r.filename} · v{r.version}
            </option>
          ))}
        </select>
      </label>
      {choices.nextCursor && (
        <button className="button secondary" disabled={busy} onClick={more}>
          {t("Load more")}
        </button>
      )}
      <button
        className="button primary"
        disabled={busy || draft.expectedRevision !== record.attribution.expectedRevision}
        onClick={async () => {
          if (await save(draft)) setDirty(false);
        }}
      >
        {t("Save reported context")}
      </button>
    </section>
  );
}
