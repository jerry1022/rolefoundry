"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, Building2, Check, Search } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import {
  companyKey,
  groupCompanies,
  type CompanyDirectory,
  type CompanyOpening,
} from "@/modules/jobs/company-directory";
import styles from "./company-explorer.module.css";

function Opening({ role }: { role: CompanyOpening }) {
  const { t, locale, fmt } = useI18n();
  const title = locale === "zh-TW" && role.translatedTitle ? role.translatedTitle : role.title;
  return (
    <div className={styles.opening}>
      <Link prefetch={false} href={"/roles/" + role.id + "/"} className={styles.title}>
        <span>{title}</span>
        <ArrowUpRight size={17} aria-hidden="true" />
      </Link>
      <p>
        {role.location || t("Location not specified")}
        {role.workplace && " · " + t(role.workplace)}
      </p>
      <p className={styles.date}>
        {t("Added to RoleFoundry {date}", {
          date: fmt.date(new Date(role.publishedAt).toISOString().slice(0, 10)),
        })}
      </p>
      <div className={styles.meta}>
        {role.recent && (
          <span>
            <Check size={14} aria-hidden="true" />
            {t("Source verified in the past 7 days")}
          </span>
        )}
        {role.salaryDisclosed && <span>{t("Salary disclosed")}</span>}
      </div>
    </div>
  );
}

export function CompanyExplorer({
  directory,
  invalid,
  back,
}: {
  directory: CompanyDirectory | null;
  invalid: boolean;
  back: string;
}) {
  const { t, locale } = useI18n();
  const [keyword, setKeyword] = useState("");
  const [remote, setRemote] = useState(false);
  const [salary, setSalary] = useState(false);
  const [recent, setRecent] = useState(false);
  const [alpha, setAlpha] = useState(false);
  const needle = companyKey(keyword);
  const all = directory?.openings ?? [];
  const visible = all.filter(
    (job) =>
      (!remote || job.workplace === "Remote") &&
      (!salary || job.salaryDisclosed) &&
      (!recent || job.recent) &&
      (!needle ||
        companyKey(
          [job.company, job.location, job.title, job.translatedTitle].filter(Boolean).join(" "),
        ).includes(needle)),
  );
  const groups = groupCompanies(visible);
  if (alpha) groups.sort((a, b) => a.key.localeCompare(b.key, locale));
  const refinements = !!(keyword || remote || salary || recent);
  return (
    <div className={styles.directory}>
      <div className={styles.nav}>
        <Link href={back} prefetch={false} className="text-link">
          {t("Browse roles")}
        </Link>
        {back !== "/jobs/" && (
          <Link href="/jobs/companies/" prefetch={false} className="text-link">
            {t("Clear job search filters")}
          </Link>
        )}
      </div>
      <h1>{t("Companies hiring for AI roles")}</h1>
      <p>
        {t(
          "Start with the newest matching job at each company. Open a job to check the original listing and prepare for the interview.",
        )}
      </p>
      {invalid ? (
        <p role="alert">
          {t("This company search link is invalid.")}
          <Link prefetch={false} href="/jobs/companies/">
            {t("Reset filters")}
          </Link>
        </p>
      ) : !directory ? (
        <p role="alert">
          {t("The public catalog is temporarily unavailable.")}{" "}
          <button type="button" className="text-link" onClick={() => window.location.reload()}>
            {t("Reload")}
          </button>
        </p>
      ) : (
        <>
          {directory.partial && (
            <p className="notice" role="status">
              {t(
                "Only part of this search could be loaded. Counts below cover the openings shown here.",
              )}
            </p>
          )}
          {back !== "/jobs/" && (
            <p className={styles.filtered}>{t("Your job search filters are still applied.")}</p>
          )}
          <section aria-label={t("Filter companies")} className={styles.controls}>
            <label className={styles.search}>
              <Search size={19} aria-hidden="true" />
              <input
                type="search"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                maxLength={200}
                aria-label={t("Search by company, job title or location")}
                placeholder={t("Company, title or location")}
              />
            </label>
            <div className={styles.actions}>
              <button type="button" aria-pressed={remote} onClick={() => setRemote(!remote)}>
                {t("Remote only")}
              </button>
              <button type="button" aria-pressed={salary} onClick={() => setSalary(!salary)}>
                {t("Salary disclosed")}
              </button>
              <button type="button" aria-pressed={recent} onClick={() => setRecent(!recent)}>
                {t("Source verified in the past 7 days")}
              </button>
              {refinements && (
                <button
                  type="button"
                  className="text-link"
                  onClick={() => {
                    setKeyword("");
                    setRemote(false);
                    setSalary(false);
                    setRecent(false);
                  }}
                >
                  {t("Clear local filters")}
                </button>
              )}
            </div>
          </section>
          <div className={styles.results}>
            <strong role="status">
              {t("Companies · {companies} / Openings · {jobs}", {
                companies: groups.length,
                jobs: visible.length,
              })}
            </strong>
            <select
              aria-label={t("Company order")}
              value={alpha ? "alpha" : "recent"}
              onChange={(e) => setAlpha(e.target.value === "alpha")}
            >
              <option value="recent">{t("Latest openings first")}</option>
              <option value="alpha">{t("Company name")}</option>
            </select>
          </div>
          {!groups.length && <p>{t("No active companies match these filters.")}</p>}
          <div className={styles.grid}>
            {groups.map(({ key, roles }) => {
              const [lead, ...rest] = roles;
              return (
                <article key={key} className={styles.card}>
                  <div className={styles.heading}>
                    <Building2 size={19} aria-hidden="true" />
                    <h2>{lead.company}</h2>
                    <span>
                      {roles.length === 1
                        ? t("1 open role")
                        : t("{count} open roles", { count: roles.length })}
                    </span>
                  </div>
                  <Opening role={lead} />
                  {!!rest.length && (
                    <details>
                      <summary>
                        {t("More jobs at {company} · {count}", {
                          company: lead.company,
                          count: rest.length,
                        })}
                      </summary>
                      <div>
                        {rest.map((role) => (
                          <Opening role={role} key={role.id} />
                        ))}
                      </div>
                    </details>
                  )}
                </article>
              );
            })}
          </div>
          <p>
            {t(
              "Counts use public listings with active sources. A recent source check does not guarantee the employer is still accepting applications.",
            )}
          </p>
        </>
      )}
    </div>
  );
}
