"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { msg, useI18n } from "@/lib/i18n";
import { ApplicationError } from "@/modules/platform/errors";
import { localizedSkillName, skillLabel } from "@/modules/skills/model";
import type { ImportAdminClient } from "@/modules/ingestion/ports";
import {
  pendingOpeningOrders,
  type ImportReview,
  type ImportSetting,
  type PendingOpeningsPage,
  type PendingOpeningsQuery,
} from "@/modules/ingestion/model";
import {
  pendingOpeningsSectionId,
  pendingQueueFromSearch,
  pendingQueueHref,
  pendingSourceFromSearch,
} from "@/modules/ingestion/review-link";
import { ImportReviewPanel } from "./review-panel";
import { LocationShortcuts } from "../jobs/location-shortcuts";

const orderLabels = {
  newest: msg("Newest observations first"),
  ready: msg("Unflagged openings first"),
  oldest: msg("Oldest observations first"),
};
type Opening = PendingOpeningsPage["data"][number];

export function PendingOpeningQueue({
  client,
  sources,
  onChanged,
  onDenied,
}: {
  client: ImportAdminClient;
  sources: ImportSetting[];
  onChanged: () => Promise<void>;
  onDenied: () => void;
}) {
  const { t, fmt, locale } = useI18n();
  const [source, setSource] = useState("");
  const [location, setLocation] = useState("");
  const [clearOnly, setClearOnly] = useState(false);
  const [order, setOrder] = useState<(typeof pendingOpeningOrders)[number]>("newest");
  const [page, setPage] = useState<PendingOpeningsPage | null>(null);
  const [applied, setApplied] = useState<PendingOpeningsQuery>({ location: "" });
  const [review, setReview] = useState<ImportReview | null>(null);
  const [nextPosition, setNextPosition] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const reviewRegion = useRef<HTMLDivElement>(null);
  const queueRegion = useRef<HTMLElement>(null);
  const checkedQueueLink = useRef(false);
  const lock = useRef(false);
  const searchEpoch = useRef(0);
  const deferred = useRef(new Set<string>());
  const currentSearch = searchEpoch.current;
  const filteredSkill = page?.facets?.skills.find((facet) => facet.id === applied.skill);

  useEffect(() => {
    if (review) reviewRegion.current?.focus();
  }, [review]);

  const perform = useCallback(
    async (action: () => Promise<void>) => {
      if (lock.current) return;
      lock.current = true;
      setBusy(true);
      setError("");
      setNotice("");
      try {
        await action();
      } catch (error) {
        setError(
          error instanceof ApplicationError
            ? error.message
            : msg("Unable to load pending openings."),
        );
        if (error instanceof ApplicationError && [401, 403].includes(error.status)) onDenied();
      } finally {
        lock.current = false;
        setBusy(false);
      }
    },
    [onDenied],
  );

  const openReview = useCallback(
    async (id: string) => {
      setReview(await client.review(id));
      setNextPosition(null);
    },
    [client],
  );

  const findOpenings = useCallback(
    (query: PendingOpeningsQuery, openFirst = false) => {
      return perform(async () => {
        const found = await client.pendingOpenings(query);
        searchEpoch.current++;
        deferred.current.clear();
        setNextPosition(null);
        setPage(found);
        setApplied(query);
        if (openFirst && found.data[0]) await openReview(found.data[0].id);
      });
    },
    [client, openReview, perform],
  );

  useEffect(() => {
    if (checkedQueueLink.current) return;
    checkedQueueLink.current = true;
    const params = new URLSearchParams(window.location.search);
    const query = pendingQueueFromSearch(params);
    if (query === undefined) return;
    queueRegion.current?.focus({ preventScroll: true });
    queueRegion.current?.scrollIntoView({ block: "start" });
    const sourceId = query?.source ?? pendingSourceFromSearch(params);
    const invalidSource =
      params.has("openingSource") &&
      !sources.some(
        (item) => item.id === sourceId && item.kind === "jobs" && item.sourceStatus === "active",
      );
    if (invalidSource || !query) {
      setError(
        invalidSource
          ? msg("This job source is unavailable for review.")
          : msg("This pending openings link has invalid filters."),
      );
      return;
    }
    setSource(query.source ?? "");
    setLocation(query.location);
    setClearOnly(query.clearOnly === "true");
    setOrder(query.order ?? "newest");
    void findOpenings(query);
  }, [findOpenings, sources]);

  function startUnflaggedReview() {
    setClearOnly(true);
    setOrder("ready");
    void findOpenings(
      {
        source: source || undefined,
        location: location.trim(),
        clearOnly: "true",
        skill: applied.skill,
        order: "ready",
      },
      true,
    );
  }

  function searchLocation(value: string) {
    void findOpenings({
      source: source || undefined,
      location: value.trim(),
      clearOnly: clearOnly ? "true" : undefined,
      skill: applied.skill,
      order,
    });
  }

  async function nextPendingReview(id: string) {
    try {
      const candidate = await client.review(id);
      return candidate.state === "pending" && candidate.sourceLatest ? candidate : undefined;
    } catch (error) {
      if (error instanceof ApplicationError && error.status === 404) return;
      throw error;
    }
  }

  async function nextOpening(
    start: PendingOpeningsPage,
    position: number,
    available: (item: Opening) => boolean,
  ) {
    let snapshot = start;
    let next = start.data.slice(position).find(available);
    const cursors = new Set<string>();
    while (!next && snapshot.nextCursor && !cursors.has(snapshot.nextCursor)) {
      const cursor = snapshot.nextCursor;
      cursors.add(cursor);
      const loaded = await client.pendingOpenings({ ...applied, cursor });
      const seen = new Set(snapshot.data.map((item) => item.id));
      const remaining = loaded.data.filter((item) => !seen.has(item.id));
      snapshot = { ...loaded, facets: start.facets, data: [...snapshot.data, ...remaining] };
      next = remaining.find(available);
    }
    return { snapshot, next };
  }

  async function openNext(position: number, deferId?: string) {
    if (!page) return;
    const available = (item: Opening) => item.id !== deferId && !deferred.current.has(item.id);
    const { snapshot, next } = await nextOpening(page, position, available);
    setPage(snapshot);
    if (!next) {
      setNotice(msg("There are no more openings in this review pass."));
      return;
    }

    let candidate = await nextPendingReview(next.id);
    if (!candidate) {
      const refreshed = await client.pendingOpenings(applied);
      const replacement = await nextOpening(
        refreshed,
        0,
        (item) => item.id !== next.id && available(item),
      );
      setPage(replacement.snapshot);
      setNextPosition(replacement.snapshot.data.length || replacement.snapshot.nextCursor ? 0 : null);
      setNotice(msg("The next opening changed. The queue was refreshed."));
      candidate = replacement.next && (await nextPendingReview(replacement.next.id));
    }
    if (!candidate) return;
    if (deferId) {
      deferred.current.add(deferId);
      setNotice(msg("Opening left pending. You can return to it from the queue."));
    }
    setReview(candidate);
    setNextPosition(null);
  }

  const currentPosition = page?.data.findIndex((item) => item.id === review?.id) ?? -1;
  function canAdvance(position: number) {
    return Boolean(
      page?.nextCursor || page?.data.slice(position).some((item) => !deferred.current.has(item.id)),
    );
  }

  return (
    <section
      className="panel section-block"
      id={pendingOpeningsSectionId}
      ref={queueRegion}
      tabIndex={-1}
      aria-label={t("Pending new openings")}
    >
      <h3>{t("Pending new openings")}</h3>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          searchLocation(location);
        }}
      >
        <fieldset className="profile-form-fields" disabled={busy}>
          <label>
            {t("Authorized source")}
            <select
              className="text-input"
              aria-label={t("Authorized source")}
              value={source}
              onChange={(event) => setSource(event.target.value)}
            >
              <option value="">{t("All job sources")}</option>
              {sources
                .filter((item) => item.kind === "jobs" && item.sourceStatus === "active")
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            {t("Posted location")}
            <input
              type="search"
              className="text-input"
              aria-label={t("Posted location")}
              value={location}
              maxLength={120}
              onChange={(event) => setLocation(event.target.value)}
            />
          </label>
          <LocationShortcuts
            active={applied.location}
            onChoose={(region) => {
              setLocation(region);
              searchLocation(region);
            }}
          />
          <label>
            <input
              type="checkbox"
              checked={clearOnly}
              onChange={(event) => setClearOnly(event.target.checked)}
            />
            {t("Exclude blocking issues and possible duplicates")}
          </label>
          <label>
            {t("Review order")}
            <select
              className="text-input"
              aria-label={t("Review order")}
              value={order}
              onChange={(event) => {
                const value = event.target.value;
                const next = pendingOpeningOrders.find((item) => item === value);
                if (next) setOrder(next);
              }}
            >
              {pendingOpeningOrders.map((item) => (
                <option key={item} value={item}>
                  {t(orderLabels[item])}
                </option>
              ))}
            </select>
          </label>
          <div className="button-row">
            <button className="button secondary" type="submit">
              {t("Find pending openings")}
            </button>
            {!review && (
              <button className="button secondary" type="button" onClick={startUnflaggedReview}>
                {t("Start reviewing unflagged openings")}
              </button>
            )}
          </div>
        </fieldset>
      </form>
      {error && (
        <p role="alert" className="notice">
          {t(error)}
        </p>
      )}
      {notice && <p role="status">{t(notice)}</p>}
      {page && (
        <a
          className="text-link"
          href={pendingQueueHref(applied)}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t("Link to these pending openings")}
          <span className="sr-only"> · {t("Opens in a new tab")}</span>
        </a>
      )}
      {page?.facets && (
        <div className="section-block">
          <p role="status">
            {t("{clear} of {total} openings have no blocking issues or duplicate flags.", {
              clear: fmt.number(page.facets.clear),
              total: fmt.number(page.facets.total),
            })}
          </p>
          {!!(page.facets.locations.length || page.facets.skills.length) && (
            <details>
              <summary>{t("Narrow by posted location or required skill")}</summary>
              {!!page.facets.locations.length && (
                <div className="button-row" role="group" aria-label={t("Posted locations")}>
                  {page.facets.locations.map((facet) => (
                    <button
                      key={facet.location}
                      type="button"
                      className="button secondary"
                      disabled={busy}
                      aria-pressed={applied.location === facet.location}
                      onClick={() => {
                        setLocation(facet.location);
                        void findOpenings({ ...applied, location: facet.location });
                      }}
                    >
                      {facet.location} · {fmt.number(facet.count)}
                    </button>
                  ))}
                </div>
              )}
              {!!page.facets.skills.length && (
                <div className="button-row" role="group" aria-label={t("Required skills")}>
                  {page.facets.skills.map((facet) => (
                    <button
                      key={facet.id}
                      type="button"
                      className="button secondary"
                      disabled={busy}
                      aria-pressed={applied.skill === facet.id}
                      onClick={() => void findOpenings({ ...applied, skill: facet.id })}
                    >
                      {localizedSkillName(facet, locale)} · {fmt.number(facet.count)}
                    </button>
                  ))}
                </div>
              )}
            </details>
          )}
        </div>
      )}
      {applied.skill && (
        <button
          type="button"
          className="button secondary"
          disabled={busy}
          onClick={() => void findOpenings({ ...applied, skill: undefined })}
        >
          {t("Clear skill filter for {skill}", {
            skill: filteredSkill
              ? localizedSkillName(filteredSkill, locale)
              : skillLabel(applied.skill),
          })}
        </button>
      )}
      {page?.data.length === 0 && <p role="status">{t("No pending openings in these results.")}</p>}
      {!!page?.data.length && (
        <ul>
          {page.data.map((item) => (
            <li key={item.id} className="section-block">
              <strong>{item.title || item.externalId}</strong>
              <p>
                {item.sourceName} · {item.location || t("Unknown / not supplied")} ·{" "}
                {fmt.date(item.observedAt)}
              </p>
              {item.blocking && <p>{t("Needs metadata correction")}</p>}
              {item.duplicate && <p>{t("Potential duplicate")}</p>}
              <div className="button-row">
                <button
                  className="button secondary"
                  disabled={busy}
                  onClick={() => void perform(() => openReview(item.id))}
                >
                  {t("Review opening")}
                </button>
                {item.sourceUrl && (
                  <a
                    href={item.sourceUrl}
                    className="text-link"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t("Open original source")}
                    <span className="sr-only"> · {t("Opens in a new tab")}</span>
                  </a>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {page?.nextCursor && (
        <button
          className="button secondary"
          disabled={busy}
          onClick={() =>
            void perform(async () => {
              const next = await client.pendingOpenings({ ...applied, cursor: page.nextCursor! });
              setPage({ ...next, facets: page.facets, data: [...page.data, ...next.data] });
            })
          }
        >
          {t("Load more pending openings")}
        </button>
      )}
      {review && (
        <div ref={reviewRegion} tabIndex={-1}>
          <ImportReviewPanel
            key={review.id}
            initial={review}
            client={client}
            onNext={
              nextPosition !== null && canAdvance(nextPosition)
                ? () => void perform(() => openNext(nextPosition))
                : undefined
            }
            onDefer={
              review.state === "pending" && currentPosition >= 0 && canAdvance(currentPosition + 1)
                ? () => void perform(() => openNext(currentPosition + 1, review.id))
                : undefined
            }
            nextBusy={busy}
            onChanged={async () => {
              let refreshStats: Promise<void> | undefined;
              if (searchEpoch.current === currentSearch) {
                const position = page?.data.findIndex((item) => item.id === review.id) ?? -1;
                setNextPosition(position >= 0 ? position : null);
                setPage((current) =>
                  current
                    ? {
                        ...current,
                        facets: null,
                        data: current.data.filter((item) => item.id !== review.id),
                      }
                    : current,
                );
                refreshStats = client.pendingOpenings(applied).then(({ facets }) => {
                  if (searchEpoch.current !== currentSearch) return;
                  setPage((current) => (current ? { ...current, facets } : current));
                });
              }
              await Promise.all([onChanged(), refreshStats]);
            }}
            onDenied={onDenied}
          />
        </div>
      )}
    </section>
  );
}
