"use client";
import Link from "next/link";
import { useCallback, useState } from "react";
import { ArrowUpRight, Building2, Check, Search, Star } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import {
  companyKey,
  companySkills,
  groupCompanies,
  type CompanyDirectory,
  type CompanyOpening,
} from "@/modules/jobs/company-directory";
import { companyGuideHref, companyGuideSkills } from "@/modules/jobs/company-share";
import type { Skill } from "@/modules/skills/catalog";
import { skillLabel } from "@/modules/skills/model";
import { skillCoursesHref } from "@/modules/learning/course-links";
import { companyQuestion } from "./company-questions";
import styles from "./company-explorer.module.css";
import { CompanySkills } from "./company-skills";
import { EmployerCheckStatus } from "./employer-check-status";
import { OpeningStatus } from "./opening-status";
import { changeCompanyFollow, companyFollowLimit, useCompanyFollows } from "./followed-companies";

type OnCheck = (version: string, listed: boolean) => void;
function Opening({
  role,
  through,
  onCheck,
}: {
  role: CompanyOpening;
  through?: number;
  onCheck: OnCheck;
}) {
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
        {through !== undefined && Date.parse(role.publishedAt) > through && (
          <span>{t("New since your last review")}</span>
        )}
        {role.recent && (
          <span>
            <Check size={14} aria-hidden="true" />
            {t("Source verified in the past 7 days")}
          </span>
        )}
        {role.salaryDisclosed && <span>{t("Salary disclosed")}</span>}
      </div>
      {!role.direct && role.employerCheck && <EmployerCheckStatus check={role.employerCheck} />}
      {role.direct && (
        <div className={styles.recheck}>
          <p>{t("No source verification in the past 7 days.")}</p>
          <OpeningStatus
            job={{
              id: role.id,
              versionId: role.versionId,
              title,
              company: role.company,
              specialization: role.direct.specialization,
              sources: [{ id: role.direct.id, url: role.direct.url, isDemo: false }],
            }}
            sourceId={role.direct.id}
            initialCheck={role.employerCheck}
            shareInCatalog
            onListingCheck={onCheck}
          />
        </div>
      )}
    </div>
  );
}

export function CompanyExplorer({
  directory,
  origin,
  initialSkill,
  invalid,
  back,
}: {
  directory: CompanyDirectory | null;
  origin: string;
  initialSkill?: Skill;
  invalid: boolean;
  back: string;
}) {
  const { t, locale } = useI18n();
  const [keyword, setKeyword] = useState("");
  const [remote, setRemote] = useState(false);
  const [salary, setSalary] = useState(false);
  const [recent, setRecent] = useState(false);
  const [alpha, setAlpha] = useState(false);
  const [missing, setMissing] = useState<Set<string>>(() => new Set());
  const onCheck = useCallback<OnCheck>((version, listed) => {
    setMissing((previous) => {
      if (previous.has(version) === !listed) return previous;
      const next = new Set(previous);
      if (listed) next.delete(version);
      else next.add(version);
      return next;
    });
  }, []);
  const follows = useCompanyFollows();
  const following = new Map(follows?.map((row) => [companyKey(row.company), row.through]));
  const [showFollowed, setShowFollowed] = useState(false);
  const [failed, setFailed] = useState(false);
  const followedOnly = showFollowed && following.size > 0;
  function change(company: string, next?: number) {
    const success = changeCompanyFollow(company, following.get(companyKey(company)), next);
    setFailed(!success);
    if (success && next === undefined && following.size === 1) setShowFollowed(false);
  }
  const needle = companyKey(keyword);
  const all = directory?.openings ?? [];
  const [extra, setExtra] = useState("");
  const skillName = initialSkill && t(skillLabel(initialSkill));
  const guides =
    back === "/jobs/" ? companyGuideSkills(all.filter((role) => !missing.has(role.versionId))) : [];
  const filtered = all.filter(
    (job) =>
      (!followedOnly || following.has(companyKey(job.company))) &&
      (!remote || job.workplace === "Remote") &&
      (!salary || job.salaryDisclosed) &&
      (!recent || job.recent) &&
      (!needle ||
        companyKey(
          [job.company, job.location, job.title, job.translatedTitle].filter(Boolean).join(" "),
        ).includes(needle)),
  );
  const pairs = initialSkill
    ? companySkills(
        filtered.filter(
          (role) =>
            !missing.has(role.versionId) && role.required.some((tag) => tag.skill === initialSkill),
        ),
      ).filter((row) => row.skill !== initialSkill)
    : [];
  const visible = extra
    ? filtered.filter((role) => role.required.some((tag) => tag.skill === extra))
    : filtered;
  const groups = groupCompanies(visible);
  const practice = visible.filter((job) => !missing.has(job.versionId));
  if (alpha) groups.sort((a, b) => a.key.localeCompare(b.key, locale));
  const refinements = !!(keyword || remote || salary || recent || extra);
  const canReview = back === "/jobs/" && !directory?.partial && !refinements;
  const newCount = practice.filter((role) => {
    const through = following.get(companyKey(role.company));
    return through !== undefined && Date.parse(role.publishedAt) > through;
  }).length;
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
      <h1>
        {skillName
          ? t("Companies hiring for {skill}", { skill: skillName })
          : t("Companies hiring for AI roles")}
      </h1>
      {initialSkill && skillName && directory && all.length > 0 ? (
        <div className={styles.question}>
          <strong>{t("RoleFoundry practice question")}</strong>
          <p>{companyQuestion(initialSkill, t)}</p>
          <Link prefetch={false} className="text-link" href={skillCoursesHref(initialSkill)}>
            {t("Explore {skill} courses", { skill: skillName })}{" "}
            <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <p>
          {t(
            "Start with the newest matching job at each company. Open a job to check the original listing and prepare for the interview.",
          )}
        </p>
      )}
      {guides.length > 0 && (
        <nav className={styles.guides} aria-label={t("Compare companies by required skill")}>
          <strong>{t("Compare companies by required skill")}</strong>
          {guides.map((skill) => (
            <Link key={skill} prefetch={false} href={companyGuideHref(skill)}>
              {t(skillLabel(skill))}
            </Link>
          ))}
        </nav>
      )}
      {follows && follows.length > 0 && (
        <details className={styles.manage}>
          <summary>{t("Manage followed companies · {count}", { count: follows.length })}</summary>
          <p>
            {t(
              "New roles stay marked until you review them in the full directory. Only this browser remembers your list.",
            )}
          </p>
          <div className={styles.actions}>
            {follows.map(({ company }) => (
              <button
                key={company}
                type="button"
                className="text-link"
                onClick={() => change(company)}
              >
                {t("Unfollow {company}", { company })}
              </button>
            ))}
          </div>
        </details>
      )}
      {(failed || !follows) && (
        <p role="alert">
          {t("Could not update followed companies. Check browser storage and reload.")}
        </p>
      )}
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
          {back !== "/jobs/" &&
            (!initialSkill || back !== "/jobs/?requiredSkill=" + initialSkill) && (
              <p className={styles.filtered}>{t("Your job search filters are still applied.")}</p>
            )}
          <section aria-label={t("Filter companies")} className={styles.controls}>
            {following.size > 0 && (
              <div className={styles.followFilter}>
                <button
                  type="button"
                  aria-pressed={followedOnly}
                  onClick={() => setShowFollowed(!followedOnly)}
                >
                  <Star size={16} aria-hidden="true" />
                  {t("Followed companies only")}
                </button>
                <span role="status">
                  {t("New in these results · {count}", { count: newCount })}
                </span>
              </div>
            )}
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
              {(refinements || followedOnly) && (
                <button
                  type="button"
                  className="text-link"
                  onClick={() => {
                    setKeyword("");
                    setRemote(false);
                    setSalary(false);
                    setRecent(false);
                    setExtra("");
                    setShowFollowed(false);
                  }}
                >
                  {t("Clear local filters")}
                </button>
              )}
            </div>
            {(pairs.length > 0 || extra) && (
              <div
                className={styles.actions}
                role="group"
                aria-label={t("Also required in the same job")}
              >
                <strong>{t("Also required in the same job")}</strong>
                {pairs.map(({ skill, en, zh, count }) => (
                  <button
                    key={skill}
                    type="button"
                    aria-pressed={extra === skill}
                    onClick={() => setExtra(extra === skill ? "" : skill)}
                  >
                    {count === 1
                      ? t("{skill} · 1 job", {
                          skill: (locale === "zh-TW" && zh) || t(en || skillLabel(skill)),
                        })
                      : t("{skill} · {count} jobs", {
                          skill: (locale === "zh-TW" && zh) || t(en || skillLabel(skill)),
                          count,
                        })}
                  </button>
                ))}
                {extra && !pairs.some((row) => row.skill === extra) && (
                  <button type="button" aria-pressed="true" onClick={() => setExtra("")}>
                    {t("{skill} · {count} jobs", { skill: t(skillLabel(extra)), count: 0 })}
                  </button>
                )}
              </div>
            )}
          </section>
          {following.size >= companyFollowLimit && (
            <p>{t("Following 30 companies. Unfollow one to add another.")}</p>
          )}
          {practice.length !== visible.length && (
            <p role="status">
              {t(
                "Listings absent from employer boards are excluded from skill counts and interview suggestions.",
              )}
            </p>
          )}
          <CompanySkills
            key={back}
            openings={practice}
            total={
              practice.length === visible.length ? groups.length : groupCompanies(practice).length
            }
            origin={origin}
            initialSkill={initialSkill}
          />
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
              const through = following.get(key);
              const tracked = through !== undefined;
              const unread =
                tracked && roles.some((role) => Date.parse(role.publishedAt) > through);
              return (
                <article key={key} className={styles.card}>
                  <div className={styles.heading}>
                    <Building2 size={19} aria-hidden="true" />
                    <h2>{lead.company}</h2>
                    <span>
                      {roles.length === 1
                        ? t("1 listing")
                        : t("{count} listings", { count: roles.length })}
                    </span>
                  </div>
                  <Opening role={lead} through={through} onCheck={onCheck} />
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
                          <Opening role={role} key={role.id} through={through} onCheck={onCheck} />
                        ))}
                      </div>
                    </details>
                  )}
                  {follows && (
                    <div className={styles.follow}>
                      <button
                        type="button"
                        className="text-link"
                        disabled={!tracked && following.size >= companyFollowLimit}
                        aria-pressed={tracked}
                        onClick={() =>
                          change(lead.company, tracked ? undefined : directory.checkedAt)
                        }
                      >
                        <Star
                          size={16}
                          fill={tracked ? "currentColor" : "none"}
                          aria-hidden="true"
                        />
                        {tracked ? t("Following on this device") : t("Follow on this device")}
                        <span className="sr-only"> · {lead.company}</span>
                      </button>
                      {unread &&
                        (canReview ? (
                          <button
                            type="button"
                            className="text-link"
                            onClick={() => change(lead.company, directory.checkedAt)}
                          >
                            {t("Mark all {count} roles reviewed", { count: roles.length })}
                          </button>
                        ) : directory.partial && back === "/jobs/" ? (
                          <span>{t("Review is available when the full directory loads.")}</span>
                        ) : (
                          <a href="/jobs/companies/" className="text-link">
                            {t("Review in full directory")}
                          </a>
                        ))}
                    </div>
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
