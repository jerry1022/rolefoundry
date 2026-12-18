"use client";
import { GuideComparison, GuidePick, useGuideComparison } from "./guide-comparison";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, ArrowUpRight, GraduationCap, MapPin, Search } from "lucide-react";
import { useI18n, useLocaleChange, type Locale } from "@/lib/i18n";
import { earlyCopy } from "@/modules/jobs/early-copy";
import {
  earlyGroups,
  earlyMatches,
  earlyQuery,
  type EarlyGroup,
  type EarlyOpening,
} from "@/modules/jobs/early-career";
import { remoteCopy } from "@/modules/jobs/remote-copy";
import { payCopy } from "@/modules/jobs/pay-copy";
import { jobSearchHref } from "@/modules/jobs/search-link";
import {
  publicRoleRequirementHref,
  requirementPracticeHref,
} from "@/modules/jobs/requirement-focus";
import { SearchFeed } from "./search-feed";
import styles from "./remote-guide.module.css";

type Props = { initial: Locale; openings: EarlyOpening[]; partial: boolean; unavailable: boolean };

function Opening({
  job,
  locale,
  selection,
}: {
  job: EarlyOpening;
  locale: Locale;
  selection: ReturnType<typeof useGuideComparison>;
}) {
  const labels = earlyCopy(locale),
    common = remoteCopy(locale),
    links = payCopy(locale);
  const title = (locale === "zh-TW" && job.zhTitle) || job.title;
  const hint = (
    <span className="sr-only">
      {" "}
      · {job.company} · {title}
    </span>
  );
  return (
    <article className={styles.role} id={"early-" + job.id}>
      <div className={styles.meta}>
        <strong>{job.company}</strong>
        <time dateTime={job.checkedAt}>
          {job.employer ? common.employer : common.checked} ·{" "}
          {new Date(job.checkedAt).toISOString().slice(0, 10)} UTC
        </time>
      </div>
      <h3>
        <Link href={"/roles/" + job.id + "/"} prefetch={false}>
          {title} <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </h3>
      <div className={styles.facts}>
        <strong>
          <MapPin size={15} aria-hidden="true" />
          {job.location || common.missing}
        </strong>
        {job.years !== null && (
          <span>
            {labels.minimum} · {job.years}
          </span>
        )}
      </div>
      {job.education ? (
        <p>
          <b>{labels.education}</b> · <span lang="en">{job.education}</span>
        </p>
      ) : job.group === "intern" ? (
        <p>{labels.unknown}</p>
      ) : null}
      {job.commitment && job.commitment !== job.education && (
        <p>
          <b>{labels.timing}</b> · <q lang="en">{job.commitment}</q>
        </p>
      )}
      {job.authorization && (
        <p>
          <b>{common.auth}</b> · {job.authorization}
        </p>
      )}
      {job.excerpt && job.excerpt.text !== job.education && (
        <p>
          <q lang="en">{job.excerpt.text}</q>{" "}
          <Link
            className="text-link"
            href={publicRoleRequirementHref(job, job.excerpt.index)}
            prefetch={false}
          >
            {labels.excerpt}
            {hint}
          </Link>
        </p>
      )}
      <div className={styles.actionsRow}>
        <a className="text-link" href={job.url} target="_blank" rel="noopener noreferrer">
          <span>{links.source}</span>
          <ArrowUpRight size={15} aria-hidden="true" />
          {hint}
          <span className="sr-only"> · {links.newTab}</span>
        </a>
        <Link
          className="text-link"
          prefetch={false}
          href={"/roles/" + job.id + "/#preparation-checklist"}
        >
          {labels.checklist}
          {hint}
        </Link>
        {job.focus >= 0 && (
          <Link
            className="text-link"
            href={requirementPracticeHref(job, job.focus)}
            prefetch={false}
          >
            {common.practice}
            {hint}
          </Link>
        )}
      </div>
      <GuidePick selection={selection} id={job.id} title={title} />
    </article>
  );
}

export function EarlyGuide({ initial, openings, partial, unavailable }: Props) {
  const { locale: current, setLocale } = useI18n();
  const { loading, failed } = useLocaleChange();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setLocale(initial, { remember: false });
    setReady(true);
  }, [initial, setLocale]);
  const locale = !ready || loading === initial || failed === initial ? initial : current;
  const selection = useGuideComparison(openings, locale);
  const labels = earlyCopy(locale),
    common = remoteCopy(locale);
  const [group, setGroup] = useState<EarlyGroup | "all">("all");
  const [place, setPlace] = useState("");
  const [only, setOnly] = useState(false);
  const filtered = earlyMatches(openings, place, only);
  const visible = filtered.filter((row) => group === "all" || group === row.group);
  const query = earlyQuery("Intern");
  function reset() {
    setPlace("");
    setGroup("all");
    setOnly(false);
  }
  return (
    <article className={styles.page} lang={locale}>
      <header className={styles.hero}>
        <div>
          <strong>
            <GraduationCap size={19} aria-hidden="true" />
            {common.recent}
          </strong>
          <h1>{labels.title}</h1>
          <p>{labels.lead}</p>
        </div>
        <Link className="text-link" prefetch={false} href="/jobs/">
          {labels.search}
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </header>
      {unavailable ? (
        <p role="status">{labels.unavailable}</p>
      ) : (
        <>
          {partial && <p className="notice">{common.partial}</p>}
          <div className={styles.filters}>
            <label className={styles.search}>
              <span>
                <Search size={16} aria-hidden="true" />
                {common.where}
              </span>
              <input
                type="search"
                className="text-input"
                autoComplete="off"
                maxLength={100}
                value={place}
                placeholder={common.example}
                onChange={(e) => setPlace(e.target.value)}
              />
            </label>
            <div>
              <label>
                <input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} />
                {labels.employerOnly}
              </label>
              <p>{labels.private}</p>
            </div>
          </div>
          <div role="group" aria-label={labels.groups} className={styles.shortcuts}>
            {(["all", ...earlyGroups] as const)
              .filter((key) => key === "all" || openings.some((job) => job.group === key))
              .map((key) => (
                <button
                  type="button"
                  key={key}
                  aria-pressed={group === key}
                  onClick={() => setGroup(key)}
                >
                  {labels[key]} ·{" "}
                  {key === "all" ? filtered.length : filtered.filter((r) => r.group === key).length}
                </button>
              ))}
            {(place || only || group !== "all") && (
              <button type="button" onClick={reset}>
                {common.reset}
              </button>
            )}
          </div>
          <div className={styles.meta}>
            <p role="status">
              {labels.result} · {visible.length}
            </p>
            <a className={styles.earlyJump} href="#internship-feed">
              {labels.subscribe} ↓
            </a>
          </div>
          <GuideComparison selection={selection} />
          <div className={styles.columns}>
            <div className={styles.results}>
              {!visible.length && <p>{common.empty}</p>}
              {earlyGroups.map((key) => {
                const items = visible.filter((job) => job.group === key);
                if (!items.length) return null;
                return (
                  <section key={key} aria-labelledby={"early-" + key}>
                    <h2 id={"early-" + key}>
                      {labels[key]} · {items.length}
                    </h2>
                    {key === "years" && <p>{labels.notice}</p>}
                    {items.map((job) => (
                      <Opening key={job.id} job={job} locale={locale} selection={selection} />
                    ))}
                  </section>
                );
              })}
            </div>
            <div
              id="internship-feed"
              className={styles.side + " " + styles.earlySide}
              tabIndex={-1}
            >
              <section>
                <h2>{labels.guide}</h2>
                <p>{labels.tip}</p>
                <Link className="text-link" href={jobSearchHref(query)} prefetch={false}>
                  {labels.subscribe}
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <p>{labels.feeds}</p>
                {ready && <SearchFeed query={query} />}
              </section>
            </div>
          </div>
        </>
      )}
    </article>
  );
}
