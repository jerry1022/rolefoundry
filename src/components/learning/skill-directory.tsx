"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, BookOpen, Clock3 } from "lucide-react";
import { type Locale, useI18n, useLocaleChange } from "@/lib/i18n";
import { publicRoleRequirementHref } from "@/modules/jobs/requirement-focus";
import { guidePath } from "@/modules/learning/course-guide";
import {
  directoryJobHref,
  directorySkillHref,
  readDirectorySkill,
  readDirectoryTarget,
  directoryMatches,
  directoryOptions,
  directoryPracticeHref,
  type SkillDirectory,
} from "@/modules/learning/skill-directory";
import { directoryCopy } from "@/modules/learning/skill-directory-copy";
import { DirectoryProject } from "./directory-project";
import styles from "./skill-directory.module.css";

const empty = { skill: "", company: "", confirmed: false, job: "" };
function ListLink({ href, locale, kind }: { href: string; locale: Locale; kind: "skill" | "job" }) {
  const copy = directoryCopy[locale];
  const copied = kind === "skill" ? copy.skillCopied : copy.copied;
  const [status, setStatus] = useState<"copied" | "manual">();
  async function copyList() {
    try {
      await navigator.clipboard.writeText(href);
      setStatus("copied");
    } catch {
      setStatus("manual");
    }
  }
  return (
    <div className={styles.target}>
      <button type="button" className="text-link" onClick={copyList}>
        {kind === "skill" ? copy.copySkill : copy.copyList}
      </button>
      <p role="status">{status === "copied" ? copied : status === "manual" ? copy.manual : null}</p>
      {status === "manual" && (
        <input
          className="text-input"
          type="url"
          readOnly
          value={href}
          aria-label={copy.manual}
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
    </div>
  );
}

export function SkillDirectoryPage({
  initial,
  data,
  origin,
}: {
  origin: string;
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
  const [changed, setChanged] = useState(false);
  const [missing, setMissing] = useState<"job" | "skill" | null>(null);
  useEffect(() => {
    function read() {
      const id = readDirectoryTarget(window.location.hash, data?.roles ?? []);
      const skill = readDirectorySkill(window.location.hash, data?.skills ?? []);
      setMissing(id === "missing" ? "job" : skill === null ? "skill" : null);
      setChanged(false);
      setFilter({ ...empty, job: id && id !== "missing" ? id : "", skill: skill ?? "" });
    }
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [data]);
  const options = data ? directoryOptions(data, filter) : [];
  const target = options.find((role) => role.id === filter.job);
  const report = data && directoryMatches(data, filter);
  function update(next: typeof empty) {
    const removed =
      !!next.job && !!data && !directoryOptions(data, next).some((role) => role.id === next.job);
    setMissing(null);
    setChanged(removed);
    setFilter(removed ? { ...next, job: "" } : next);
  }
  const skills = new Map(
    data?.skills.map((tag) => [tag.id, (locale === "zh-TW" && tag.zh) || tag.en]),
  );
  const companies = new Map(data?.companies);
  const roleText = (role: SkillDirectory["roles"][number]) =>
    [companies.get(role.company), (locale === "zh-TW" && role.zh) || role.title, role.location]
      .filter(Boolean)
      .join(" · ");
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
                  onChange={(event) => update({ ...filter, skill: event.target.value })}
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
                  onChange={(event) => update({ ...filter, company: event.target.value })}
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
              <label className={styles.target}>
                {copy.target}
                <select
                  value={filter.job}
                  disabled={!options.length}
                  onChange={(event) => update({ ...filter, job: event.target.value })}
                >
                  <option value="">
                    {copy.anyRole} · {options.length}
                  </option>
                  {options
                    .sort((a, b) => roleText(a).localeCompare(roleText(b), locale))
                    .map((role) => (
                      <option key={role.id} value={role.id}>
                        {roleText(role)}
                      </option>
                    ))}
                </select>
              </label>
              {target && <p className={styles.target}>{roleText(target)}</p>}
              {target && (
                <ListLink
                  kind="job"
                  key={target.versionId + locale}
                  locale={locale}
                  href={origin + directoryJobHref(locale, target, true)}
                />
              )}
              {!target && filter.skill && report.courses.length > 0 && (
                <ListLink
                  kind="skill"
                  key={filter.skill + locale}
                  locale={locale}
                  href={origin + directorySkillHref(locale, filter.skill)}
                />
              )}
              {missing && (
                <p role="status" className={styles.target}>
                  {missing === "skill" ? copy.skillMissing : copy.missing}
                </p>
              )}
              {changed && (
                <p role="status" className={styles.target}>
                  {copy.changed}
                </p>
              )}
              <label className={styles.check}>
                <input
                  type="checkbox"
                  checked={filter.confirmed}
                  onChange={(event) => update({ ...filter, confirmed: event.target.checked })}
                />
                {copy.confirmed}
              </label>
              <button
                type="button"
                className="text-link"
                onClick={() => update(empty)}
                disabled={!filter.company && !filter.skill && !filter.confirmed && !filter.job}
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
          {target && report.courses.length > 0 && (
            <DirectoryProject
              key={JSON.stringify([target.versionId, filter.skill])}
              rows={report.courses}
              skills={skills}
              locale={locale}
            />
          )}
          <p className="muted">{copy.scope}</p>
          {!report.courses.length && <p>{copy.empty}</p>}
          <section aria-label={copy.results} className={styles.grid}>
            {report.courses.map(({ course, example, employers, roles, counts }) => {
              const { role, requirement } = example;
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
                    {roleText(role)}
                    {tab}
                  </Link>
                  <Link
                    className={styles.practice}
                    href={directoryPracticeHref(course, example, locale)}
                    target="_blank"
                    rel="noopener noreferrer"
                    prefetch={false}
                  >
                    {copy.rehearse} · {skills.get(requirement.skill)}{" "}
                    <ArrowUpRight size={15} aria-hidden="true" />
                    <span className="sr-only">
                      {" "}
                      · {course.title} · {roleText(role)}
                    </span>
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
            })}
          </section>
        </>
      )}
    </article>
  );
}
