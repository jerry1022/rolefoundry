"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, SlidersHorizontal } from "lucide-react";
import { useI18n, type Locale } from "@/lib/i18n";
import { EmployerCheckStatus } from "@/components/jobs/employer-check-status";
import { GuideComparison, GuidePick, useGuideComparison } from "../jobs/guide-comparison";
import { StudyInvite } from "./study-invite";
import { SearchFeed } from "@/components/jobs/search-feed";
import { workplaces } from "@/modules/jobs/model";
import { jobSearchHref, radarSearchHref } from "@/modules/jobs/search-link";
import { type LearningCourse } from "@/modules/learning/model";
import {
  courseExamples,
  guideJobQuery,
  type GuideFilters,
  type CourseOpening,
} from "@/modules/learning/course-guide";
import { guideCopy } from "@/modules/learning/course-guide-copy";
import { skillLabel } from "@/modules/skills/model";
import styles from "./course-guide.module.css";

export function CourseJobs({
  origin,
  course,
  openings,
  partial,
  locale,
  ready,
}: {
  origin: string;
  course: LearningCourse;
  openings: CourseOpening[];
  partial: boolean;
  locale: Locale;
  ready: boolean;
}) {
  const { t } = useI18n();
  const labels = guideCopy[locale];
  const selection = useGuideComparison(openings, locale);
  const newTab = <span className="sr-only"> · {labels.newTab}</span>;
  const [filters, setFilters] = useState<GuideFilters>({});
  const [extra, setExtra] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const firstAdded = useRef<number | null>(null);
  useEffect(() => {
    if (firstAdded.current === null) return;
    const item = grid.current?.children[firstAdded.current];
    firstAdded.current = null;
    if (item instanceof HTMLElement) {
      item.focus({ preventScroll: true });
      item.scrollIntoView({ block: "start" });
    }
  }, [extra]);
  const change = (values: GuideFilters) => {
    firstAdded.current = null;
    setFilters(values);
    setExtra(0);
  };
  const active = !!(
    filters.location ||
    filters.skill ||
    filters.workplace ||
    filters.salary ||
    filters.employerConfirmed
  );
  const matches = courseExamples(course, openings, filters, extra);
  const query = guideJobQuery(course, filters);
  const search = query && jobSearchHref(query);
  const radar = query && radarSearchHref(query);
  const locations = Array.from(
    new Set(
      openings.map((job) => job.location).filter((location): location is string => !!location),
    ),
  ).sort();
  const skillName = (item: CourseOpening["required"][number]) =>
    (locale === "zh-TW" && item.zh) || t(item.en || skillLabel(item.skill));
  const more = matches.examples.length < matches.jobs;
  return (
    <section className={styles.roles} aria-labelledby="guide-jobs-heading">
      <div className={styles.row}>
        <h2 tabIndex={-1} ref={heading} id="guide-jobs-heading">
          {labels.roles}
        </h2>
        <strong role="status">
          {(openings.length > 0 || !partial) && (
            <>
              {matches.employers}{" "}
              {locale === "en" && matches.employers === 1 ? "employer" : labels.employers} ·{" "}
              {matches.jobs} {locale === "en" && matches.jobs === 1 ? "job" : labels.jobs}
            </>
          )}
        </strong>
      </div>
      {partial && <p>{labels.partial}</p>}
      {openings.length > 0 && <p>{labels.about}</p>}
      {ready && (
        <details className={styles.filters}>
          <summary>
            <SlidersHorizontal size={16} aria-hidden="true" /> {labels.filters}
            {active && " · " + matches.jobs}
          </summary>
          <div className={styles.fields}>
            <label>
              {labels.city}
              <input
                className="text-input"
                type="search"
                maxLength={200}
                autoComplete="off"
                list="guide-locations"
                value={filters.location ?? ""}
                placeholder={labels.anyPlace}
                onChange={(e) => change({ ...filters, location: e.currentTarget.value })}
              />
              <datalist id="guide-locations">
                {locations.map((value) => (
                  <option key={value} value={value} />
                ))}
              </datalist>
            </label>
            <label>
              {t("Required skill")}
              <select
                className="text-input"
                value={filters.skill ?? (course.skills.length === 1 ? course.skills[0] : "")}
                onChange={(e) => change({ ...filters, skill: e.currentTarget.value })}
              >
                {course.skills.length > 1 && <option value="">{labels.oneSkill}</option>}
                {course.skills.map((skill) => (
                  <option key={skill} value={skill}>
                    {t(skillLabel(skill))}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("Workplace")}
              <select
                className="text-input"
                value={filters.workplace ?? ""}
                onChange={(e) =>
                  change({
                    ...filters,
                    workplace: workplaces.find((w) => w === e.currentTarget.value),
                  })
                }
              >
                <option value="">{t("Any workplace")}</option>
                {workplaces.map((w) => (
                  <option key={w} value={w}>
                    {t(w)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className={styles.row}>
            <label className={styles.option}>
              <input
                type="checkbox"
                checked={filters.salary ?? false}
                onChange={(e) => change({ ...filters, salary: e.currentTarget.checked })}
              />
              {t("Salary disclosed")}
            </label>
            <label className={styles.option}>
              <input
                type="checkbox"
                checked={filters.employerConfirmed ?? false}
                onChange={(e) => change({ ...filters, employerConfirmed: e.currentTarget.checked })}
              />
              {t("Employer posting found in the past 7 days")}
            </label>
            <button
              className="button secondary"
              type="button"
              disabled={!active}
              onClick={() => change({})}
            >
              {labels.clear}
            </button>
          </div>
          {filters.workplace === "Remote" && <p>{labels.remoteNote}</p>}
          {filters.employerConfirmed && (
            <p>
              {t(
                "The source and employer posting both passed checks in the past 7 days. Check the original listing before applying.",
              )}
            </p>
          )}
          {query && search && radar ? (
            <div className={styles.follow}>
              <div className={styles.actions}>
                <Link
                  className="text-link"
                  href={search}
                  prefetch={false}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {labels.viewSearch}
                  {newTab}
                </Link>
                <Link
                  className="text-link"
                  href={radar}
                  prefetch={false}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t("Preview in job radar")}
                  {newTab}
                </Link>
              </div>
              <SearchFeed key={search} query={query} />
            </div>
          ) : (
            <p>{labels.chooseSkill}</p>
          )}
        </details>
      )}
      <GuideComparison selection={selection}>
        <StudyInvite
          origin={origin}
          course={course}
          locale={locale}
          openings={openings}
          ids={selection.picked.map((item) => item.id)}
        />
      </GuideComparison>
      {!matches.jobs && <p>{active ? labels.none : labels.empty}</p>}
      <div className={styles.grid} ref={grid}>
        {matches.examples.map(
          ({
            id,
            company,
            title,
            translatedTitle,
            location,
            workplace,
            salaryDisclosed,
            recent,
            employerCheck,
            required,
            tag,
            href,
            practice,
            lesson,
          }) => (
            <article className={styles.job} key={href} tabIndex={-1}>
              <div>
                {company}
                {location && <> · {location}</>}
                {workplace && <> · {t(workplace)}</>}
              </div>
              <h3>
                <Link href={href} prefetch={false} target="_blank" rel="noopener noreferrer">
                  {(locale === "zh-TW" && translatedTitle) || title}{" "}
                  <ArrowUpRight size={16} aria-hidden="true" />
                  {newTab}
                </Link>
              </h3>
              {employerCheck ? (
                <EmployerCheckStatus check={employerCheck} />
              ) : (
                !recent && <small>{labels.older}</small>
              )}
              {salaryDisclosed && <small>{t("Salary disclosed")}</small>}
              <div className={styles.tags}>
                {required.map((item) => (
                  <span key={item.skill}>{skillName(item)}</span>
                ))}
              </div>
              {lesson && (
                <small>
                  {labels.lesson} · <span lang="en">{lesson.title}</span> · {lesson.minutes}{" "}
                  {labels.minutes}
                </small>
              )}
              <Link
                className="text-link"
                prefetch={false}
                target="_blank"
                rel="noopener noreferrer"
                href={practice + "#course-" + locale}
              >
                {labels.rehearse} · {skillName(tag)}
                <span className="sr-only">
                  {" "}
                  · {company} · {title}
                </span>
                {newTab}
              </Link>
              {ready && openings.length >= 2 && (
                <GuidePick
                  selection={selection}
                  id={id}
                  title={(locale === "zh-TW" && translatedTitle) || title}
                />
              )}
            </article>
          ),
        )}
      </div>
      <div className={styles.actions}>
        {ready && more && (
          <button
            className="button secondary"
            type="button"
            onClick={() => {
              firstAdded.current = matches.examples.length;
              setExtra((value) => value + 8);
            }}
          >
            {labels.more} · {matches.examples.length} / {matches.jobs}
          </button>
        )}
        {extra > 0 && (
          <button
            className="text-link"
            type="button"
            onClick={() => {
              setExtra(0);
              heading.current?.focus();
            }}
          >
            {labels.less}
          </button>
        )}
        <Link
          href="/jobs/"
          prefetch={false}
          target="_blank"
          rel="noopener noreferrer"
          className="text-link"
        >
          {labels.browse} <ArrowUpRight size={16} aria-hidden="true" />
          {newTab}
        </Link>
      </div>
    </section>
  );
}
