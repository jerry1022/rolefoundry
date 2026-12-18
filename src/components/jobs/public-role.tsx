"use client";
import type { OpeningAlternative } from "@/modules/jobs/opening-alternatives";
import { briefs } from "@/lib/lab-briefs";
import { labLibraryHref } from "@/modules/learning/lab-quiz";
import { experienceReferences } from "@/modules/jobs/experience";
import { roleRequirementExercise } from "@/lib/requirement-workshops";
import { useCatalogReturn } from "./catalog-return";
import { BrowserSaveOffer } from "./browser-save-offer";
import { RelatedRoles } from "./related-roles";
import { RolePrepChecklist } from "./role-prep-checklist";
import { ApplicationMentions } from "./application-mentions";
import { OpeningAlternatives } from "./opening-alternatives";
import { useOpeningChecks } from "./use-opening-checks";
import { OpeningStatus } from "./opening-status";
import { InterviewerQuestions } from "./interviewer-questions";
import { RoleLearning } from "./role-learning";
import { SearchRecovery } from "./search-recovery";
import { ReportSource } from "./report-source";
import type { SourceReportClient } from "@/modules/jobs/source-reports";
import { EmployerCheckStatus } from "./employer-check-status";
import { jobSearchHref } from "@/modules/jobs/search-link";
import { widerJobSearch } from "@/modules/jobs/search-recovery";
import { headlineEmployerCheck } from "@/modules/jobs/source-checks";
import Link from "next/link";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import {
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  Link2,
  Bookmark,
  Check,
  Copy,
  Compass,
  ListChecks,
  Files,
  FileText,
  Target,
  Sparkles,
} from "lucide-react";
import { localizedJobText, type PublishedJob } from "@/modules/jobs/model";
import { labelsForLocale, skillLabel } from "@/modules/skills/model";
import { useI18n, msg } from "@/lib/i18n";
import { levelLabels } from "./job-card";
import type { BookmarkClient } from "@/modules/jobs/ports";
import { ApplicationError } from "@/modules/platform/errors";
import { comparisonHref, maxComparedRoles } from "@/modules/jobs/comparison";
import { toggleComparedRole, useComparedRoles } from "./comparison-selection";
import { roleSignInHref } from "@/modules/jobs/role-signin";
import {
  isPostingRequirementHash,
  publishedRequirementAnchor,
  requirementExerciseHref,
} from "@/modules/jobs/requirement-focus";
import "./public-role.css";

function subscribeToPostingFragment(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  window.addEventListener("popstate", onChange);
  window.addEventListener("pageshow", onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("popstate", onChange);
    window.removeEventListener("pageshow", onChange);
  };
}

function postingRequirementFromLocation() {
  const hash = window.location.hash;
  return isPostingRequirementHash(hash) ? hash.slice(1) : null;
}

function RequirementLink({ url, description }: { url: string; description: string }) {
  const { t } = useI18n();
  const [result, setResult] = useState<"copied" | "manual" | null>(null);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (result !== "copied") return;
    const timer = window.setTimeout(() => setResult(null), 3000);
    return () => window.clearTimeout(timer);
  }, [result]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setResult("copied");
    } catch {
      setResult("manual");
      requestAnimationFrame(() => {
        field.current?.focus();
        field.current?.select();
      });
    }
  }

  return (
    <>
      <button
        type="button"
        className="text-link requirement-link"
        aria-label={t("Copy link to this requirement")}
        title={t("Copy link to this requirement")}
        aria-describedby={description}
        onClick={() => void copyLink()}
      >
        {result === "copied" ? (
          <Check size={17} aria-hidden="true" />
        ) : (
          <Link2 size={17} aria-hidden="true" />
        )}
      </button>
      <span role="status" className="sr-only">
        {result === "copied" && t("Requirement link copied.")}
      </span>
      {result === "manual" && (
        <label>
          {t("Copy this requirement link manually")}
          <input
            className="text-input"
            readOnly
            ref={field}
            value={url}
            onFocus={(event) => event.currentTarget.select()}
          />
        </label>
      )}
    </>
  );
}

export function PublicRolePage({
  job,
  shareUrl,
  opening,
  client,
  reports,
}: {
  job: PublishedJob;
  shareUrl: string;
  opening: {
    sourceId: string;
    url: string;
    recentlyVerified: boolean;
    alternatives?: OpeningAlternative[];
  };
  client: BookmarkClient;
  reports: SourceReportClient;
}) {
  const { t, fmt, locale } = useI18n(),
    text = localizedJobText(job, locale);
  const [notice, setNotice] = useState(""),
    [manualCopy, setManualCopy] = useState(false);
  const searchReturn = useCatalogReturn(job.id);
  const requirementLabel = useId();
  const requestedRequirement = useSyncExternalStore(
    subscribeToPostingFragment,
    postingRequirementFromLocation,
    () => null,
  );
  const linkedRequirement = requestedRequirement
    ? job.requirements.findIndex(
        (_, index) => publishedRequirementAnchor(job, index) === requestedRequirement,
      )
    : -1;
  const currentRequirement = linkedRequirement >= 0 ? requestedRequirement : null;
  const missingRequirement = requestedRequirement !== null && currentRequirement === null;
  const copyField = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false),
    [saved, setSaved] = useState(false),
    [login, setLogin] = useState(false),
    [saveError, setSaveError] = useState("");
  useEffect(() => {
    if (!requestedRequirement) return;
    const target = document.getElementById(currentRequirement ?? "requirements");
    target?.focus({ preventScroll: true });
  }, [requestedRequirement, currentRequirement]);
  // Loading the saved locale can move the row after the initial fragment navigation.
  // Leave the reader alone once focus has moved elsewhere.
  useEffect(() => {
    if (!requestedRequirement) return;
    const target = document.getElementById(currentRequirement ?? "requirements");
    if (target && document.activeElement === target) target.scrollIntoView({ block: "start" });
  }, [requestedRequirement, currentRequirement, locale]);
  async function save() {
    setSaving(true);
    setSaveError("");
    setLogin(false);
    try {
      await client.save(job.id);
      setSaved(true);
      setNotice(msg("Role saved privately to your account. No application was sent."));
    } catch (e) {
      if (e instanceof ApplicationError && e.status === 401) setLogin(true);
      else
        setSaveError(
          e instanceof ApplicationError ? e.message : msg("Unable to save this role. Try again."),
        );
    } finally {
      setSaving(false);
    }
  }
  const experienceRows = experienceReferences(job.requirements);
  const hasPublicSource = job.sources.some((source) => !source.isDemo);
  const { roles: compared } = useComparedRoles();
  const selectedForComparison = compared.some(({ id }) => id === job.id);
  const comparisonFull = !selectedForComparison && compared.length >= maxComparedRoles;
  const employerCheck = headlineEmployerCheck(job.sources);
  const checks = useOpeningChecks(true);
  const live = checks(job, opening.sourceId)?.result;
  const observed = typeof live === "object" ? live.status : null;
  const showAlternatives =
    hasPublicSource &&
    observed !== "listed" &&
    (opening.alternatives !== undefined || observed === "not-listed");
  const practiceUrl = `${process.env.NEXT_PUBLIC_BASE_PATH || ""}/warmup/?job=${job.id}`;
  async function copy() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setNotice(msg("Public role link copied."));
    } catch {
      setManualCopy(true);
      setNotice(msg("Copy the public role link from the field below."));
      requestAnimationFrame(() => {
        copyField.current?.focus();
        copyField.current?.select();
      });
    }
  }
  return (
    <article className="public-role">
      <div className="role-topbar">
        <Link className="text-link" prefetch={false} href={searchReturn ?? "/jobs/"}>
          <Compass size={16} aria-hidden="true" />
          {searchReturn ? t("Back to my search") : t("Browse roles")}
        </Link>

        <button
          className="text-link"
          type="button"
          onClick={() => void copy()}
          aria-label={t("Copy public role link")}
          title={t("Copy public role link")}
        >
          <Copy size={16} aria-hidden="true" />
        </button>
        <button
          className="text-link"
          type="button"
          disabled={saving || saved}
          onClick={() => void save()}
        >
          {saved ? (
            <Check size={16} aria-hidden="true" />
          ) : (
            <Bookmark size={16} aria-hidden="true" />
          )}
          {saved ? t("Saved") : t("Save role")}
        </button>
      </div>
      <header className="page-heading" id="role-overview" tabIndex={-1}>
        <div>
          <p className="eyebrow">{job.company}</p>
          <h1 lang={text.lang}>{text.title}</h1>
          <p className="page-description" lang={text.lang}>
            {text.summary}
          </p>
        </div>
      </header>
      <div className="tags">
        <span className="skill-tag">
          {job.workplace ? t(job.workplace) : t("Workplace not specified")}
        </span>
        <span className="skill-tag">{job.location || t("Location not specified")}</span>
        <span className="skill-tag">
          {job.level ? t(levelLabels[job.level]) : t("Level not specified")}
        </span>
      </div>
      {job.sources.some((s) => s.isDemo) && (
        <p className="notice">{t("Demonstration listing; fictional data")}</p>
      )}
      <p className="muted">
        {t("Added to RoleFoundry {date}", { date: fmt.date(job.publishedAt) })} ·{" "}
        {job.salary
          ? `${job.salary.currency} ${job.salary.min === null ? t("Unknown lower bound") : fmt.number(job.salary.min)} – ${job.salary.max === null ? t("Unknown upper bound") : fmt.number(job.salary.max)} / ${t(job.salary.interval)}`
          : t("Salary undisclosed")}
      </p>
      <OpeningStatus
        standalone
        checks={checks}
        key={opening.sourceId + opening.url}
        job={job}
        sourceId={opening.sourceId}
      />
      {showAlternatives && (
        <>
          {employerCheck?.status === "not-listed" && observed !== "not-listed" && (
            <EmployerCheckStatus check={employerCheck} />
          )}
          <OpeningAlternatives job={job} initial={opening.alternatives} />
        </>
      )}
      <div className="button-row role-next-actions">
        <a
          className={showAlternatives ? "button secondary" : "button primary"}
          href={opening.url}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t("View original opening")}
          <ArrowUpRight size={16} aria-hidden="true" />
        </a>
        <Link className="button secondary" prefetch={false} href={`/prepare/?job=${job.id}`}>
          {t("Prepare for this role")}
        </Link>
        {hasPublicSource && (
          <a className="button secondary" href={practiceUrl}>
            {t("Practice for this role")}
          </a>
        )}
      </div>
      <div className="role-quick-links">
        <a className="text-link" href="#requirements">
          <ListChecks size={16} aria-hidden="true" />
          {t("Requirements")} · {job.requirements.length}
        </a>
        <a className="text-link" href="#application-tools">
          {t("Application tools")}
        </a>
        {hasPublicSource && (
          <section className="public-role-comparison" aria-label={t("Role comparison selection")}>
            <label className="public-role-comparison-toggle">
              <input
                type="checkbox"
                aria-label={t("Compare {title}", { title: text.title })}
                checked={selectedForComparison}
                disabled={comparisonFull}
                onChange={() => toggleComparedRole(job.id, job.title)}
              />
              {t("Add to comparison")}
            </label>
            {compared.length > 0 && (
              <span className="muted" role="status">
                {t("{n} of 3 roles selected", { n: compared.length })}
              </span>
            )}
            {compared.length >= 2 && (
              <Link
                className="text-link"
                prefetch={false}
                href={comparisonHref(compared.map(({ id }) => id))}
              >
                {t("Compare selected roles")}
              </Link>
            )}
            {comparisonFull && (
              <Link className="text-link" prefetch={false} href="/jobs/">
                {t("Edit comparison selection")}
              </Link>
            )}
          </section>
        )}
      </div>
      {!showAlternatives && !observed && employerCheck && (
        <EmployerCheckStatus check={employerCheck} />
      )}
      {!showAlternatives && hasPublicSource && !opening.recentlyVerified && (
        <p className="muted">
          <Link className="text-link" href={jobSearchHref(widerJobSearch())} prefetch={false}>
            {t("Browse verified roles")}
          </Link>
        </p>
      )}
      {login && hasPublicSource && job.sources.every((source) => !source.isDemo) ? (
        <BrowserSaveOffer job={job} />
      ) : (
        login && (
          <p className="notice">
            <Link href={roleSignInHref(job.id)}>{t("Sign in to save roles")}</Link>
          </p>
        )
      )}
      {saveError && (
        <p className="notice" role="alert">
          {t(saveError)}
        </p>
      )}
      {notice && (
        <p role="status" className="notice">
          {t(notice)}
        </p>
      )}
      {manualCopy && (
        <label>
          {t("Public role link")}
          <input
            ref={copyField}
            className="text-input"
            aria-label={t("Public role link")}
            readOnly
            value={shareUrl}
          />
        </label>
      )}
      {hasPublicSource && (
        <ApplicationMentions
          key={"mentions-" + job.versionId}
          job={job}
          requirements={job.requirements.flatMap((r, index) =>
            r.priority === "mandatory" ? [{ text: r.text, index }] : [],
          )}
        />
      )}
      {hasPublicSource && <RelatedRoles key={job.versionId} job={job} />}
      <div className="public-role-columns">
        <div>
          <section className="panel">
            <h2>{t("Responsibilities")}</h2>
            <ul lang={text.lang}>
              {text.responsibilities.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
            {hasPublicSource && (
              <Link
                className="public-role-lab"
                href={labLibraryHref(locale, job.specialization)}
                prefetch={false}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>
                  <small>{t("Portfolio practice")}</small>
                  {t(briefs[job.specialization].title)}
                </span>
                <ArrowUpRight size={18} aria-hidden="true" />
              </Link>
            )}
          </section>
          {hasPublicSource && (
            <RoleLearning
              job={job}
              directoryEligible={
                opening.recentlyVerified &&
                !showAlternatives &&
                employerCheck?.status !== "not-listed"
              }
            />
          )}
          <section className="panel">
            <h2 tabIndex={-1} id="requirements" className="public-role-requirements-heading">
              {t("Requirements")}
            </h2>
            {hasPublicSource && <RolePrepChecklist key={job.versionId} job={job} />}
            {missingRequirement && (
              <p role="status">
                {t(
                  "This link no longer identifies a published requirement. Review the current requirements below.",
                )}
              </p>
            )}
            {job.requirements.map((r, i) => {
              const anchor = publishedRequirementAnchor(job, i);
              const exercise = hasPublicSource && roleRequirementExercise(job, i);
              return (
                <div
                  className="public-role-requirement"
                  id={anchor}
                  tabIndex={-1}
                  role="group"
                  aria-labelledby={`${requirementLabel}-${i}`}
                  aria-current={anchor === currentRequirement ? "location" : undefined}
                  key={i}
                >
                  {anchor === currentRequirement && (
                    <div className="requirement-context">
                      <span className="eyebrow">{job.company}</span>
                      <strong lang={text.lang}>{text.title}</strong>
                      <div>
                        {searchReturn && (
                          <Link className="text-link" href={searchReturn} prefetch={false}>
                            <ArrowLeft size={15} aria-hidden="true" />
                            {t("Back to results")}
                          </Link>
                        )}
                        <a className="text-link" href="#role-overview">
                          <ArrowUp size={15} aria-hidden="true" />
                          {t("Role overview")}
                        </a>
                        {hasPublicSource &&
                          !showAlternatives &&
                          (observed === "listed" || employerCheck?.status !== "not-listed") && (
                            <a
                              className="text-link"
                              href={opening.url}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              {t("Open source posting")}
                              <ArrowUpRight size={15} aria-hidden="true" />
                              <span className="sr-only">{t("Opens in a new tab")}</span>
                            </a>
                          )}
                      </div>
                    </div>
                  )}
                  <div className="requirement-priority">
                    <strong>{r.priority === "mandatory" ? t("Mandatory") : t("Preferred")}</strong>
                    {hasPublicSource && (
                      <RequirementLink
                        url={`${shareUrl}#${anchor}`}
                        description={`${requirementLabel}-${i}`}
                      />
                    )}
                  </div>
                  <p id={`${requirementLabel}-${i}`} lang="en">
                    {r.text}
                  </p>
                  <div className="tags">
                    {r.skills.map((skill) => (
                      <span className="skill-tag" key={skill}>
                        {skillLabel(
                          skill,
                          labelsForLocale(locale, { en: r.skillLabels, zhTw: r.skillLabelsZhTw }),
                        )}
                      </span>
                    ))}
                  </div>
                  {hasPublicSource && (
                    <div className="button-row">
                      <a
                        className="text-link public-role-practice"
                        aria-describedby={`${requirementLabel}-${i}`}
                        href={`${practiceUrl}&version=${job.versionId}&requirement=${i}`}
                      >
                        {t("Practice this requirement")}
                      </a>
                      {exercise && (
                        <Link
                          className="text-link public-role-practice"
                          aria-describedby={`${requirementLabel}-${i}`}
                          href={exercise.href}
                          prefetch={false}
                        >
                          {t(exercise.label)}
                        </Link>
                      )}
                      {process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" && (
                        <Link
                          className="text-link public-role-practice"
                          aria-describedby={`${requirementLabel}-${i}`}
                          href={requirementExerciseHref("/interviews/", job, i)}
                          prefetch={false}
                        >
                          {t("Mock interview for this requirement")}
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
          {hasPublicSource && (
            <InterviewerQuestions
              key={job.versionId}
              job={job}
              linkedRequirement={linkedRequirement >= 0 ? linkedRequirement : undefined}
            />
          )}
        </div>
        <div>
          <section
            id="application-tools"
            tabIndex={-1}
            className="panel role-application-tools"
            aria-label={t("Application tools")}
          >
            <h2>{t("Application tools")}</h2>
            {process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" && hasPublicSource && (
              <Link className="text-link" prefetch={false} href={`/interviews/?job=${job.id}`}>
                <Sparkles size={17} aria-hidden="true" />
                {t("Mock interview for this role")}
              </Link>
            )}
            {process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" && hasPublicSource && (
              <Link className="text-link" prefetch={false} href={`/applications/?job=${job.id}`}>
                <Files size={17} aria-hidden="true" />
                {t("Prepare a tracking record")}
              </Link>
            )}
            <Link className="text-link" prefetch={false} href={`/matches/?job=${job.id}`}>
              <Target size={17} aria-hidden="true" />
              {t("Compare with my evidence")}
            </Link>
            <Link className="text-link" prefetch={false} href={`/resume/?job=${job.id}`}>
              <FileText size={17} aria-hidden="true" />
              {t("Review resume for this role")}
            </Link>
          </section>
          <section className="panel">
            <h2>{t("Conditions")}</h2>
            <dl>
              <dt>{t("Work authorization")}</dt>
              <dd>{job.conditions.workAuthorization || t("Unknown / not supplied")}</dd>
              <dt>{t("Education")}</dt>
              <dd>{job.conditions.education || t("Unknown / not supplied")}</dd>
              <dt>{t("Experience")}</dt>
              <dd>
                {job.conditions.experienceYears === null
                  ? experienceRows.length
                    ? t("Check the original wording for experience requirements and alternatives.")
                    : t("Unknown / not supplied")
                  : t("{years} years stated by the source", {
                      years: job.conditions.experienceYears,
                    })}
                {experienceRows.length > 0 && (
                  <div className="button-row">
                    {experienceRows.map((index) => (
                      <a
                        key={index}
                        className="text-link"
                        href={"#" + publishedRequirementAnchor(job, index)}
                      >
                        {t("Read experience requirement {number}", { number: index + 1 })}
                      </a>
                    ))}
                  </div>
                )}
              </dd>
            </dl>
            <p className="muted">
              {t(
                "Check location and work authorization with the original publisher before preparing an application.",
              )}
            </p>
          </section>
          <section className="panel">
            <h2>{t("Sources and freshness")}</h2>
            {job.sources.map((source) => (
              <div key={source.id} className="public-role-source">
                <h3>
                  {source.publisher} · {source.name}
                </h3>
                <p>{source.rightsSummary}</p>
                {source.employerCheck && <EmployerCheckStatus check={source.employerCheck} />}
                <p className="muted">
                  {source.freshness === "uncertain"
                    ? t("The latest check failed; availability is uncertain.")
                    : t("Last observed as active; check the original source before applying.")}
                </p>
                <p className="muted">
                  {source.lastValidatedAt
                    ? t("Last successful validation: {date}.", {
                        date: fmt.date(source.lastValidatedAt),
                      })
                    : t("Last successful validation: Not yet independently validated.")}
                </p>
                <a
                  className="button secondary"
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t("Visit original source ↗")}
                </a>
                {!source.isDemo && (
                  <ReportSource jobId={job.id} sourceId={source.id} client={reports} />
                )}
              </div>
            ))}
          </section>
        </div>
      </div>
      <p className="muted">
        {t(
          "Opening a link or saving this role does not submit an application. No hiring probability is implied. Job version {version}.",
          { version: job.version },
        )}
      </p>
      <Link className="button secondary" prefetch={false} href="/radar/">
        {t("Personal job radar")}
      </Link>
    </article>
  );
}
export function PublicRoleUnavailable() {
  const { t } = useI18n();
  return (
    <section className="panel section-block">
      <h1>{t("This public role is unavailable.")}</h1>
      <p>
        {t(
          "It may have expired or been removed. Browse current openings and verify their original sources.",
        )}
      </p>
      <Link className="button primary" href="/jobs/">
        {t("Browse roles")}
      </Link>
      {process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" && <SearchRecovery />}
    </section>
  );
}
