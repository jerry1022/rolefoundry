"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, BookOpen, Clock3 } from "lucide-react";
import { type Locale, useI18n, useLocaleChange } from "@/lib/i18n";
import { publicRoleRequirementHref } from "@/modules/jobs/requirement-focus";
import { guidePath } from "@/modules/learning/course-guide";
import { directoryMatches, type SkillDirectory } from "@/modules/learning/skill-directory";
import { directoryCopy } from "@/modules/learning/skill-directory-copy";
import styles from "./skill-directory.module.css";

const empty = { skill: "", company: "", confirmed: false };
export function SkillDirectoryPage({
  initial,
  data,
}: {
  initial: Locale;
  data: SkillDirectory | null;
}) {
  const { locale: current, setLocale } = useI18n();
  const { loading, failed } = useLocaleChange();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setLocale(initial, { remember: false });
    setReady(true);
  }, [initial, setLocale]);
  const locale = !ready || loading === initial || failed === initial ? initial : current;
  const copy = directoryCopy[locale];
  const [filter, setFilter] = useState(empty);
  const report = data && directoryMatches(data, filter);
  const skills = new Map(
    data?.skills.map((tag) => [tag.id, (locale === "zh-TW" && tag.zh) || tag.en]),
  );
  const companies = new Map(data?.companies);
  const tab = <span className="sr-only"> · {copy.tab}</span>;
  return (
    <article lang={locale} className={styles.page}>
      <header>
        <Link className="text-link" prefetch={false} href="/courses/#course-search">
          <BookOpen size={17} aria-hidden="true" /> {copy.browse}
        </Link>
        <h1>{copy.title}</h1>
        <p>{copy.description}</p>
      </header>
      {data?.partial && <p role="status">{copy.partial}</p>}
      {!data || !report ? (
        <p role="status">{copy.unavailable}</p>
      ) : !data.roles.length ? (
        <p role="status">{copy.none}</p>
      ) : (
        <>
          {ready && (
            <div className={styles.filters}>
              <label>
                {copy.skill}
                <select
                  value={filter.skill}
                  onChange={(event) => setFilter({ ...filter, skill: event.target.value })}
                >
                  <option value="">{copy.allSkills}</option>
                  {Array.from(skills)
                    .sort((a, b) => a[1].localeCompare(b[1], locale))
                    .map(([id, label]) => (
                      <option value={id} key={id}>
                        {label}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                {copy.company}
                <select
                  value={filter.company}
                  onChange={(event) => setFilter({ ...filter, company: event.target.value })}
                >
                  <option value="">{copy.allCompanies}</option>
                  {Array.from(companies)
                    .sort((a, b) => a[1].localeCompare(b[1], locale))
                    .map(([id, label]) => (
                      <option value={id} key={id}>
                        {label}
                      </option>
                    ))}
                </select>
              </label>
              <label className={styles.check}>
                <input
                  type="checkbox"
                  checked={filter.confirmed}
                  onChange={(event) => setFilter({ ...filter, confirmed: event.target.checked })}
                />
                {copy.confirmed}
              </label>
              <button
                type="button"
                className="text-link"
                onClick={() => setFilter(empty)}
                disabled={!filter.company && !filter.skill && !filter.confirmed}
              >
                {copy.reset}
              </button>
            </div>
          )}
          <div className={styles.stats} role="status" aria-atomic="true">
            {[
              [copy.courses, report.courses.length],
              [copy.employers, report.employers],
              [copy.roles, report.roles],
            ].map(([label, count]) => (
              <span key={label}>
                {label} <strong>{count}</strong>
              </span>
            ))}
          </div>
          <p className="muted">{copy.scope}</p>
          {!report.courses.length && <p>{copy.empty}</p>}
          <section aria-label={copy.results} className={styles.grid}>
            {report.courses.map(
              ({ course, example: { role, requirement }, employers, roles, counts }) => {
                const href = guidePath(
                  course.slug,
                  course.languages.includes(locale) ? locale : "en",
                );
                return (
                  <article key={course.slug} className={styles.card}>
                    <div className={styles.numbers}>
                      {copy.employers} {employers} · {copy.roles} {roles}
                    </div>
                    <h2 lang="en">{course.title}</h2>
                    <ul aria-label={copy.mentions}>
                      {counts.map(([id, n]) => (
                        <li key={id}>
                          {skills.get(id)} · {n}
                        </li>
                      ))}
                    </ul>
                    <Link
                      className={styles.example}
                      href={publicRoleRequirementHref(role, requirement.index)}
                      prefetch={false}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span>
                        {copy.example} · {skills.get(requirement.skill)}{" "}
                        <ArrowUpRight size={14} aria-hidden="true" />
                      </span>
                      {companies.get(role.company)} ·{" "}
                      {(locale === "zh-TW" && role.zh) || role.title}
                      {tab}
                    </Link>
                    <div className={styles.time}>
                      <Clock3 size={16} aria-hidden="true" /> {course.minutes} {copy.time}
                    </div>
                    <div className={styles.links}>
                      <Link className="button secondary" prefetch={false} href={href}>
                        {copy.guide}
                        <span className="sr-only"> · {course.title}</span>
                      </Link>
                      <a
                        className="text-link"
                        href={course.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {copy.study} <ArrowUpRight size={15} aria-hidden="true" />
                        <span className="sr-only"> · {course.title}</span>
                        {tab}
                      </a>
                    </div>
                  </article>
                );
              },
            )}
          </section>
        </>
      )}
    </article>
  );
}
