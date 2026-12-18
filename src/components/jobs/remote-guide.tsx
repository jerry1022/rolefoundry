"use client";
import { GuideComparison, GuidePick, useGuideComparison } from "./guide-comparison";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, Copy, Globe2, MapPin, Mic, Search } from "lucide-react";
import { useI18n, useLocaleChange, type Locale } from "@/lib/i18n";
import { PostedPay, postedAmount } from "./posted-pay";
import { payCopy } from "@/modules/jobs/pay-copy";
import { remoteCopy } from "@/modules/jobs/remote-copy";
import {
  isAnywhere,
  remoteMatches,
  remotePlaces,
  remoteQuery,
  type RemoteOpening,
} from "@/modules/jobs/remote-guide";
import { cityGuideHref, jobCities, cityNames } from "@/modules/jobs/city-guide";
import { requirementPracticeHref } from "@/modules/jobs/requirement-focus";
import { jobSearchHref } from "@/modules/jobs/search-link";
import { skillLabel } from "@/modules/skills/model";
import { SearchFeed } from "./search-feed";
import styles from "./remote-guide.module.css";

type Props = { initial: Locale; openings: RemoteOpening[]; partial: boolean; unavailable: boolean };
type Labels = ReturnType<typeof remoteCopy>;

function Question({ labels }: { labels: Labels }) {
  const input = useRef<HTMLTextAreaElement>(null);
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(labels.template);
      setCopied(true);
    } catch {
      input.current?.focus();
      input.current?.select();
    }
  }
  return (
    <details className={styles.question}>
      <summary>{labels.question}</summary>
      <textarea
        readOnly
        ref={input}
        className="text-input"
        aria-label={labels.question}
        value={labels.template}
        rows={6}
      />
      <button type="button" onClick={() => void copy()} className="text-link">
        <Copy size={16} aria-hidden="true" />
        {copied ? labels.copied : labels.copy}
      </button>
    </details>
  );
}
function salaryText(salary: RemoteOpening["salary"], labels: Labels, locale: Locale) {
  if (!salary) return labels.noPay;
  return salary.currency + " " + postedAmount(salary, locale) + " / " + labels[salary.interval];
}

export function RemoteGuide({ initial, openings, partial, unavailable }: Props) {
  const { locale: current, setLocale, t } = useI18n();
  const { loading, failed } = useLocaleChange();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setLocale(initial, { remember: false });
    setReady(true);
  }, [initial, setLocale]);
  const locale = !ready || loading === initial || failed === initial ? initial : current;
  const selection = useGuideComparison(openings, locale);
  const labels = remoteCopy(locale);
  const [place, setPlace] = useState("");
  const [include, setInclude] = useState(true);
  const [paid, setPaid] = useState(false);
  const [payReset, setPayReset] = useState(0);
  const payLabels = payCopy(locale);
  const { explicit, wider } = remoteMatches(openings, place, include, paid);
  const query = remoteQuery(paid);
  const shortcuts = useMemo(() => remotePlaces(openings, paid), [openings, paid]);
  function list(rows: RemoteOpening[]) {
    return rows.map((job) => {
      const title = (locale === "zh-TW" && job.translatedTitle) || job.title;
      const { focus } = job;
      return (
        <article className={styles.role} key={job.id} id={"remote-" + job.id} tabIndex={-1}>
          <div className={styles.meta}>
            <strong>{job.company}</strong>
            <time dateTime={job.checkedAt}>
              {job.employer ? labels.employer : labels.checked} ·{" "}
              {new Date(job.checkedAt).toISOString().slice(0, 10)} UTC
            </time>
          </div>
          <h3>
            <Link prefetch={false} href={`/roles/${job.id}/`}>
              {title} <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </h3>
          <div className={styles.facts}>
            <strong>
              <MapPin size={15} aria-hidden="true" />
              {job.location || labels.missing}
            </strong>
            <span>{salaryText(job.salary, labels, locale)}</span>
          </div>
          {job.authorization && (
            <p>
              <b>{labels.auth}</b> · {job.authorization}
            </p>
          )}
          {job.evidence && (
            <p>
              <b>{labels.excerpt}</b> · <q>{job.evidence}</q>
            </p>
          )}
          <div className={styles.actionsRow}>
            <a
              className="text-link"
              href={job.source.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span>
                {payLabels.source} · {job.source.publisher}
              </span>
              <ArrowUpRight size={15} aria-hidden="true" />
              <span className="sr-only">
                {" "}
                · {job.company} · {title} · {payLabels.newTab}
              </span>
            </a>
            {focus && (
              <Link
                className="text-link"
                prefetch={false}
                href={requirementPracticeHref(job, focus.index)}
              >
                <Mic size={15} aria-hidden="true" />
                <span>
                  {labels.practice} ·{" "}
                  {(locale === "zh-TW" && focus.zh) || t(focus.en || skillLabel(focus.skill))}
                </span>
                <span className="sr-only">
                  {" "}
                  · {job.company} · {title}
                </span>
              </Link>
            )}
            {job.salary && (
              <a href="#remote-pay" className={styles.returnLink}>
                ↑ {payLabels.back}
              </a>
            )}
          </div>
          <GuidePick selection={selection} id={job.id} title={title} />
        </article>
      );
    });
  }
  return (
    <article className={styles.page} lang={locale}>
      <header className={styles.hero}>
        <div>
          <strong>
            <Globe2 size={17} aria-hidden="true" />
            {labels.recent}
          </strong>
          <h1>{labels.title}</h1>
          <p>{labels.lead}</p>
        </div>
        <nav aria-label={labels.related}>
          {jobCities.map((city) => (
            <Link
              className="text-link"
              key={city}
              href={cityGuideHref(city, locale)}
              prefetch={false}
            >
              {cityNames[city][locale]} <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          ))}
        </nav>
      </header>
      {unavailable ? (
        <p role="status">{labels.unavailable}</p>
      ) : (
        <>
          {partial && <p className="notice">{labels.partial}</p>}
          <div className={styles.filters}>
            <label className={styles.search}>
              <span>
                <Search size={16} aria-hidden="true" />
                {labels.where}
              </span>
              <input
                type="search"
                autoComplete="off"
                className="text-input"
                value={place}
                placeholder={labels.example}
                maxLength={100}
                onChange={(e) => setPlace(e.target.value)}
              />
            </label>
            <div>
              <label>
                <input
                  type="checkbox"
                  disabled={isAnywhere(place)}
                  checked={isAnywhere(place) || include}
                  onChange={(e) => setInclude(e.target.checked)}
                />
                {labels.any}
              </label>
              <label>
                <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} />
                {labels.pay}
              </label>
            </div>
            <div className={styles.actions}>
              <a className="text-link" href="#remote-results">
                {labels.all} · {explicit.length + wider.length} ↓
              </a>
              <button
                className="text-link"
                type="button"
                onClick={() => {
                  setPlace("");
                  setInclude(true);
                  setPaid(false);
                  setPayReset((k) => k + 1);
                }}
              >
                {labels.reset}
              </button>
            </div>
          </div>
          {shortcuts.length > 0 && (
            <div className={styles.shortcuts}>
              {shortcuts.map(({ name, count }) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={place === name}
                  onClick={() => setPlace(place === name ? "" : name)}
                >
                  {name} · {count}
                </button>
              ))}
            </div>
          )}
          <p className="muted">{labels.hint}</p>
          <PostedPay
            key={payReset}
            openings={openings}
            visible={[...explicit, ...wider]}
            locale={locale}
          />
          {isAnywhere(place) && <p>{labels.caution}</p>}
        </>
      )}
      <GuideComparison selection={selection} />
      <div className={styles.columns}>
        <div id="remote-results" className={styles.results} tabIndex={-1}>
          {!unavailable && (
            <>
              <h2 aria-live="polite">
                {place.trim() ? labels.match : labels.all} · {explicit.length}
              </h2>
              {!explicit.length && !wider.length && <p>{labels.empty}</p>}
              {list(explicit)}
              {!!wider.length && (
                <>
                  <h2>
                    {labels.worldwide} · {wider.length}
                  </h2>
                  <p>{labels.caution}</p>
                  {list(wider)}
                </>
              )}
            </>
          )}
        </div>
        <div className={styles.side}>
          <Question key={locale} labels={labels} />
          <section>
            <h2>{labels.follow}</h2>
            <p>{labels.scope}</p>
            <Link className="text-link" prefetch={false} href={jobSearchHref(query)}>
              {labels.search}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
            {ready && <SearchFeed key={jobSearchHref(query)} query={query} />}
          </section>
        </div>
      </div>
    </article>
  );
}
