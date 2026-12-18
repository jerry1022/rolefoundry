"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { BriefcaseBusiness, ChevronDown, Pin, RefreshCw } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { createCatalogClient } from "@/modules/jobs/adapters/http-client";
import { ApplicationError } from "@/modules/platform/errors";
import { BrowserSaveOffer } from "@/components/jobs/browser-save-offer";
import { publicRoleRequirementHref } from "@/modules/jobs/requirement-focus";
import {
  catalogOpeningSource,
  discoverableOpening,
  hasRecentSourceValidation,
} from "@/modules/jobs/source-checks";
import { appendCatalogPage, type CatalogSample } from "@/modules/jobs/catalog-sample";
import {
  practiceRequirements,
  practiceTerms,
  type PracticeMatch,
} from "@/modules/learning/practice-requirements";
import type { PracticeCase } from "@/modules/learning/role-practice";
import { OpeningStatus } from "@/components/jobs/opening-status";
import type { useOpeningChecks } from "@/components/jobs/use-opening-checks";
import styles from "./practice-requirements.module.css";

const catalog = createCatalogClient();

export function PracticeRequirements({
  item,
  pinned,
  pin,
  cache,
  remember,
  triggerLabel,
  checks,
}: {
  item: PracticeCase;
  triggerLabel: string;
  checks: ReturnType<typeof useOpeningChecks>;
  pinned?: PracticeMatch;
  pin: (match?: PracticeMatch) => void;
  cache?: CatalogSample;
  remember: (cache: CatalogSample) => void;
}) {
  const { t } = useI18n();
  const [open, toggle] = useState(false);
  const [status, setStatus] = useState<"idle" | "busy" | "failed" | "changed" | "moreFailed">(
    "idle",
  );
  const [keyword, setKeyword] = useState("");
  const [openedAt, setOpenedAt] = useState(0);
  const [limit, setLimit] = useState(3);
  const request = useRef<AbortController | null>(null);
  const selected = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => () => request.current?.abort(), []);
  const results = useMemo(
    () =>
      cache
        ? practiceRequirements(cache.jobs, item.id, Math.max(openedAt, cache.asOf), keyword)
        : [],
    [item.id, cache, openedAt, keyword],
  );

  async function load(more = false) {
    if (more && !cache?.nextCursor) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setStatus("busy");
    try {
      const page = await catalog.list(
        {
          q: "",
          sort: "newest",
          limit: 50,
          ...(more && { cursor: cache?.nextCursor ?? undefined }),
        },
        AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
      );
      if (controller.signal.aborted) return;
      const next = appendCatalogPage(more ? cache : undefined, page, Date.now());
      if (!next) return setStatus("changed");
      remember(next);
      if (!more) setLimit(3);
      setStatus("idle");
    } catch (error) {
      if (controller.signal.aborted) return;
      if (more && error instanceof ApplicationError && [400, 409].includes(error.status))
        setStatus("changed");
      else setStatus(more ? "moreFailed" : "failed");
    }
  }
  function expand() {
    toggle(!open);
    if (!open) setOpenedAt(Date.now());
    if (!open && !cache) void load();
  }
  function choose(match?: PracticeMatch) {
    pin(match);
    toggle(false);
    requestAnimationFrame(() => {
      const target = match ? selected.current : trigger.current;
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "nearest" });
    });
  }
  function excerpt(match: PracticeMatch, active: boolean) {
    const { job, index, term, start, checked } = match;
    const row = job.requirements[index];
    const asOf = Math.max(openedAt, cache?.asOf ?? 0);
    const source = catalogOpeningSource(job, asOf);
    const check = checks(job, source?.id);
    const old =
      !hasRecentSourceValidation(job.sources, asOf) &&
      !(typeof check?.result === "object" && check.result.status === "listed");
    const current = active
      ? cache?.jobs.find((row) => row.id === job.id && row.versionId === job.versionId)
      : job;
    const eligible = current && discoverableOpening(current, Math.max(openedAt, cache?.asOf ?? 0));
    const available = eligible && !check?.withdrawn && check?.result !== "checking";
    return (
      <>
        <strong lang="en">
          {job.company} · {job.title}
        </strong>
        <p>
          <span lang="en">{[job.location, job.level].filter(Boolean).join(" · ")}</span>
        </p>
        <p>
          {row.priority === "mandatory" ? t("Mandatory") : t("Preferred")} ·{" "}
          {checked
            ? t("Source checked on {date}", { date: checked.slice(0, 10) })
            : t("Source check date unavailable")}
        </p>
        <blockquote lang="en">
          {row.text.slice(0, start)}
          <mark>{term}</mark>
          {row.text.slice(start + term.length)}
        </blockquote>
        <Link
          className="text-link"
          href={publicRoleRequirementHref(job, index)}
          prefetch={false}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t("Read the requirement in context")}
          <span className="sr-only">
            {" "}
            · {job.company} · {t("Opens separately")}
          </span>
        </Link>
        {old && !check?.withdrawn && (
          <p className={styles.older}>{t("No source verification in the past 7 days.")}</p>
        )}
        {source && <OpeningStatus job={job} sourceId={source.id} checks={checks} />}
        {check?.withdrawn && (
          <p>{t("The employer no longer lists this opening. Check again before using it.")}</p>
        )}
        {active && !eligible && (
          <p>
            {t(
              "This saved requirement is outside the current results. Open the job to check its latest version.",
            )}
          </p>
        )}
        {active && available && <BrowserSaveOffer job={job} fromPractice />}
        {active ? (
          <button className="text-link" type="button" onClick={() => choose()}>
            {t("Remove from my answer notes")}
          </button>
        ) : (
          <button
            className="button secondary"
            type="button"
            disabled={!available}
            onClick={() => choose(match)}
          >
            <Pin size={15} aria-hidden="true" />
            {pinned ? t("Replace the pinned requirement") : t("Pin to my answer notes")}
            <span className="sr-only">
              {" "}
              · {job.company} · {job.title}
            </span>
          </button>
        )}
      </>
    );
  }
  const narrowed = keyword.trim().length > 0;
  return (
    <div className={styles.bridge}>
      <button
        type="button"
        ref={trigger}
        className={styles.toggle}
        onClick={expand}
        aria-expanded={open}
        aria-controls="practice-job-results"
      >
        <BriefcaseBusiness aria-hidden="true" size={18} />
        {triggerLabel}
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      <div hidden={!open} id="practice-job-results">
        {open && (
          <>
            <p>
              {t(
                "Search requirements in batches of 50 postings, newest first. A mention alone cannot establish eligibility.",
              )}
            </p>
            {status === "busy" && <p role="status">{t("Loading job requirements…")}</p>}
            {status === "failed" && (
              <div role="alert">
                <p>
                  {t("Could not refresh job requirements. Your practice notes are still here.")}
                </p>
                <button className="text-link" type="button" onClick={() => void load()}>
                  {t("Retry job lookup")}
                </button>
              </div>
            )}
            {status === "changed" && (
              <p role="alert">
                {t(
                  "The catalog changed. Refresh postings to start again. Your notes are still here.",
                )}
              </p>
            )}
            {status === "moreFailed" && (
              <p role="alert">
                {t("Could not load the next postings. You can retry without losing your results.")}
              </p>
            )}
            {cache && (
              <>
                <details>
                  <summary>{t("Terms for this question")}</summary>
                  <p>{practiceTerms[item.id].join(" · ")}</p>
                </details>
                <label className={styles.label}>
                  {t("Replace these terms with a keyword")}
                  <input
                    type="search"
                    maxLength={64}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder={t("Try SQL or Python")}
                    value={keyword}
                    onChange={(e) => {
                      setKeyword(e.target.value);
                      setLimit(3);
                    }}
                  />
                </label>
                <p>{t("Your keyword and answers stay on this page.")}</p>
                {narrowed && (
                  <button
                    className="text-link"
                    type="button"
                    onClick={() => {
                      setKeyword("");
                      setLimit(3);
                    }}
                  >
                    {t("Use the exercise terms again")}
                  </button>
                )}
                <div className={styles.summary}>
                  <span role="status">
                    {t("{count} postings with a matching requirement", { count: results.length })}
                  </span>
                  <button
                    type="button"
                    className="text-link"
                    disabled={status === "busy"}
                    onClick={() => void load()}
                  >
                    <RefreshCw size={14} aria-hidden="true" />
                    {t("Refresh postings")}
                  </button>
                </div>
                <div className={styles.pagination}>
                  <span role="status">
                    {t("Postings searched · {count}", { count: cache.jobs.length })}
                  </span>
                  {cache.nextCursor && status !== "changed" && (
                    <button
                      type="button"
                      className="text-link"
                      disabled={status === "busy"}
                      onClick={() => void load(true)}
                    >
                      {t("Search the next 50 postings")}
                    </button>
                  )}
                </div>
                {cache.limited && (
                  <p>
                    {t(
                      "You reached the 300-posting limit. Browse all jobs to search beyond this sample.",
                    )}
                  </p>
                )}
                {!results.length && cache.nextCursor && status !== "changed" ? (
                  <p>{t("No matches yet. Search more postings or try another term.")}</p>
                ) : !results.length ? (
                  <p>
                    {t("No matches in this sample. Try another term or browse the full catalog.")}{" "}
                    <Link href="/jobs/" prefetch={false} target="_blank" rel="noopener noreferrer">
                      {t("Browse all jobs")}
                      <span className="sr-only"> · {t("Opens separately")}</span>
                    </Link>
                  </p>
                ) : (
                  <ul>
                    {results.slice(0, limit).map((match) => (
                      <li key={match.job.versionId}>{excerpt(match, false)}</li>
                    ))}
                  </ul>
                )}
                {results.length > limit && (
                  <button
                    className="text-link"
                    type="button"
                    onClick={() => setLimit((n) => n + 3)}
                  >
                    {t("Show more requirements")}
                  </button>
                )}
              </>
            )}
          </>
        )}
      </div>
      {pinned && !open && (
        <div className={styles.selected} ref={selected} tabIndex={-1}>
          <h3>
            <Pin size={16} aria-hidden="true" />
            {t("Requirement for this answer")}
          </h3>
          {excerpt(pinned, true)}
          <p>
            {t(
              "Connect this requirement to one thing you actually did. Describe your part and how you checked the outcome. Keep the sample data separate.",
            )}
          </p>
        </div>
      )}
    </div>
  );
}
