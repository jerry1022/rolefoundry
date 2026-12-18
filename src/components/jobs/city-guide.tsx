"use client";
import { GuideComparison, GuidePick, useGuideComparison } from "./guide-comparison";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, ArrowRight, BookOpen, Link2, MapPin, Mic, CheckCircle2 } from "lucide-react";
import { useI18n, useLocaleChange, type Locale } from "@/lib/i18n";
import { cityCopy } from "@/modules/jobs/city-copy";
import {
  cityGuideHref,
  cityNames,
  cityQuery,
  employerCount,
  jobCities,
  shareCity,
  type JobCity,
} from "@/modules/jobs/city-guide";
import type { CompanyOpening } from "@/modules/jobs/company-directory";
import {
  publicRoleRequirementHref,
  requirementPracticeHref,
} from "@/modules/jobs/requirement-focus";
import { jobSearchHref, radarSearchHref } from "@/modules/jobs/search-link";
import { guidePath } from "@/modules/learning/course-guide";
import { skillLabel } from "@/modules/skills/model";
import { SearchFeed } from "./search-feed";
import { CitySkyline } from "./city-skyline";
import styles from "./city-guide.module.css";

type Opening = Pick<
  CompanyOpening,
  | "id"
  | "versionId"
  | "company"
  | "title"
  | "translatedTitle"
  | "location"
  | "required"
  | "employerCheck"
>;
type Tag = { skill: string; en?: string; zh?: string };
type Props = {
  city: JobCity;
  initial: Locale;
  origin: string;
  openings: Opening[];
  tags: (Tag & { count: number })[];
  lessons: {
    skill: string;
    title: string;
    href: string;
    slug: string;
    languages: Locale[];
    unit: { title: string; minutes: number } | null;
  }[];
  partial: boolean;
  unavailable: boolean;
};

function Share({ href, labels }: { href: string; labels: ReturnType<typeof cityCopy> }) {
  const [result, setResult] = useState<"copied" | "manual">();
  return (
    <div className={styles.share}>
      <button
        type="button"
        className="text-link"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(href);
            setResult("copied");
          } catch {
            setResult("manual");
          }
        }}
      >
        <Link2 size={16} aria-hidden="true" />
        <span aria-live="polite">{result === "copied" ? labels.copied : labels.share}</span>
      </button>
      {result === "manual" && (
        <input
          className="text-input"
          readOnly
          aria-label={labels.share}
          value={href}
          onFocus={(e) => e.target.select()}
        />
      )}
    </div>
  );
}

export function CityGuide({
  city,
  initial,
  origin,
  openings,
  tags,
  lessons,
  partial,
  unavailable,
}: Props) {
  const { locale: current, setLocale, t } = useI18n();
  const { loading, failed } = useLocaleChange();
  const [ready, setReady] = useState(false);
  const [selected, setSelected] = useState<string>();
  useEffect(() => {
    setLocale(initial, { remember: false });
    setReady(true);
  }, [setLocale, initial]);
  const locale = !ready || loading === initial || failed === initial ? initial : current;
  const selection = useGuideComparison(openings, locale);
  const labels = cityCopy(city, locale);
  const label = (tag: Tag) => (locale === "zh-TW" && tag.zh) || t(tag.en || skillLabel(tag.skill));
  const results = selected
    ? openings.filter((role) => role.required.some((tag) => tag.skill === selected))
    : openings;
  const lesson = selected ? lessons.find((l) => l.skill === selected) : lessons[0];
  const topic = tags.find((tag) => tag.skill === lesson?.skill);
  const query = cityQuery(city, selected);
  const radar = radarSearchHref(query);
  const share = shareCity(origin, city, locale);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  return (
    <article className={styles.page} lang={locale}>
      <div className={styles.row}>
        <nav aria-label={labels.guides} className={styles.cities}>
          <MapPin size={18} aria-hidden="true" />
          {jobCities.map((c) => (
            <Link
              key={c}
              prefetch={false}
              aria-current={city === c ? "page" : undefined}
              href={cityGuideHref(c, locale)}
            >
              {cityNames[c][locale]}
            </Link>
          ))}
        </nav>
        <Share key={share} href={share} labels={labels} />
      </div>
      <header className={styles.hero}>
        <div>
          <strong>{labels.guides}</strong>
          <h1>{labels.title}</h1>
          <p>{labels.evidence}</p>
        </div>
        <CitySkyline city={city} />
      </header>
      {unavailable ? (
        <p role="status">{labels.problem}</p>
      ) : (
        <>
          {partial && <p role="status">{labels.partial}</p>}
          {tags.length > 0 && (
            <div role="group" className={styles.skills} aria-label={labels.skill}>
              <button type="button" aria-pressed={!selected} onClick={() => setSelected(undefined)}>
                {labels.all} <span>{openings.length}</span>
              </button>
              {tags.map((tag) => (
                <button
                  type="button"
                  key={tag.skill}
                  aria-pressed={selected === tag.skill}
                  onClick={() => setSelected(selected === tag.skill ? undefined : tag.skill)}
                >
                  {label(tag)} <span>{tag.count}</span>
                </button>
              ))}
            </div>
          )}
          <h2>
            <span role="status">{labels.count(results.length, employerCount(results))}</span>
          </h2>
        </>
      )}
      <GuideComparison selection={selection} />
      <div className={styles.layout}>
        <div className={styles.results}>
          {!unavailable && !openings.length && <p>{labels.empty}</p>}
          {results.map((job) => {
            const focus = selected
              ? job.required.find((tag) => tag.skill === selected)
              : job.required[0];
            const title = (locale === "zh-TW" && job.translatedTitle) || job.title;
            const checked = job.employerCheck?.checkedAt;
            return (
              <article key={job.id} className={styles.role}>
                <div className={styles.row}>
                  <strong>{job.company}</strong>
                  {checked && (
                    <small>
                      <CheckCircle2 size={15} aria-hidden="true" />
                      {labels.checked}{" "}
                      <time dateTime={checked}>{date.format(Date.parse(checked))} UTC</time>
                    </small>
                  )}
                </div>
                <h3>
                  <Link
                    prefetch={false}
                    href={
                      focus ? publicRoleRequirementHref(job, focus.index) : "/roles/" + job.id + "/"
                    }
                  >
                    {title}
                    <ArrowUpRight size={18} aria-hidden="true" />
                  </Link>
                </h3>
                <p>{job.location}</p>
                <div className={styles.row}>
                  {job.required.length > 0 && (
                    <div className={styles.tags}>
                      {job.required.map((tag) => (
                        <span key={tag.skill} data-selected={tag.skill === focus?.skill}>
                          {label(tag)}
                        </span>
                      ))}
                    </div>
                  )}
                  {focus ? (
                    <Link
                      prefetch={false}
                      className="text-link"
                      href={requirementPracticeHref(job, focus.index)}
                    >
                      <Mic size={16} aria-hidden="true" />
                      {labels.practice} · {label(focus)}
                      <span className="sr-only"> · {title}</span>
                    </Link>
                  ) : (
                    <Link prefetch={false} className="text-link" href={"/roles/" + job.id + "/"}>
                      {labels.other}
                      <ArrowRight size={16} aria-hidden="true" />
                    </Link>
                  )}
                </div>
                <GuidePick selection={selection} id={job.id} title={title} />
              </article>
            );
          })}
        </div>
        <div className={styles.side}>
          {lesson && topic && (
            <section className={styles.study}>
              <strong>
                <BookOpen size={17} aria-hidden="true" />
                {label(topic)}
              </strong>
              <h2>{labels.prepare}</h2>
              <h3 lang="en">{lesson.title}</h3>
              {lesson.unit && (
                <p>
                  {labels.lesson} · <span lang="en">{lesson.unit.title}</span> ·{" "}
                  {lesson.unit.minutes} {labels.minute}
                </p>
              )}
              <a
                className="button primary"
                href={lesson.href}
                target="_blank"
                rel="noopener noreferrer"
              >
                {labels.study}
                <ArrowUpRight size={16} aria-hidden="true" />
              </a>
              <Link
                className="text-link"
                prefetch={false}
                href={guidePath(lesson.slug, lesson.languages.includes(locale) ? locale : "en")}
              >
                {labels.exercise}
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </section>
          )}
          <section className={styles.follow}>
            <h2>{labels.follow}</h2>
            <Link className="text-link" prefetch={false} href={jobSearchHref(query)}>
              {labels.search}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
            {radar && (
              <Link className="text-link" prefetch={false} href={radar}>
                {labels.radar}
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            )}
            {ready && <SearchFeed key={jobSearchHref(query)} query={query} />}
          </section>
        </div>
      </div>
      <Link
        prefetch={false}
        href={jobSearchHref({ ...cityQuery(city), freshness: undefined })}
        className="text-link"
      >
        {labels.full}
        <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </article>
  );
}
