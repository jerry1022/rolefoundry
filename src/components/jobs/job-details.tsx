"use client";
import { EmployerCheckStatus } from "./employer-check-status";
import { useEffect, useRef, useState } from "react";
import { GuardedLink as Link } from "../ui/navigation-guard";
import { localizedJobText, type PublishedJob, type JobQuery } from "@/modules/jobs/model";
import { labelsForLocale, skillLabel } from "@/modules/skills/model";
import { useI18n } from "@/lib/i18n";
import { ArrowUpRight, ListChecks, ChevronRight } from "lucide-react";
import { jobSearchHref } from "@/modules/jobs/search-link";
import { preferredOpeningSource } from "@/modules/jobs/source-checks";
import { requirementPracticeHref } from "@/modules/jobs/requirement-focus";
import { OpeningStatus } from "./opening-status";
import { openingAnchor, useRememberSearch } from "./catalog-return";
import { PublishedSalary, levelLabels } from "./job-card";
import styles from "./job-details.module.css";

export function JobDetails({
  job,
  search,
  asOf,
  onListingCheck,
  onClose,
}: {
  job: PublishedJob;
  search?: JobQuery;
  asOf?: number | null;
  onListingCheck?: (version: string, listed: boolean) => void;
  onClose: () => void;
}) {
  const { t, fmt, locale } = useI18n();
  const text = localizedJobText(job, locale);
  const remember = useRememberSearch();
  const [openedAt] = useState(Date.now);
  const when = asOf ?? openedAt;
  const opening =
    !job.expiresAt || Date.parse(job.expiresAt) > when
      ? preferredOpeningSource(job.sources, when)
      : undefined;
  const practice = job.sources.some((source) => !source.isDemo);
  const mandatory = job.requirements.filter((r) => r.priority === "mandatory").length;
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  function dismiss() {
    // Close natively before unmounting so that focus can leave the modal.
    dialog.current?.close();
    onClose();
    if (search) document.getElementById(openingAnchor(job.id))?.focus({ preventScroll: true });
  }
  return (
    <dialog
      ref={dialog}
      className={`catalog-dialog ${styles.dialog}`}
      aria-labelledby="catalog-job-title"
      onCancel={dismiss}
    >
      <div className={`catalog-dialog-top ${styles.header}`}>
        <small>{job.company}</small>
        <button className="button secondary" onClick={dismiss} aria-label={t("Close job details")}>
          {t("Close")}
        </button>
      </div>
      <h2 id="catalog-job-title" lang={text.lang}>
        {text.title}
      </h2>
      <div className="tags">
        <span className="skill-tag">{job.location || t("Location not specified")}</span>
        <span className="skill-tag">
          {job.workplace ? t(job.workplace) : t("Workplace not specified")}
        </span>
        <span className="skill-tag">
          {job.level ? t(levelLabels[job.level]) : t("Level not specified")}
        </span>
        {job.sources.some((source) => source.isDemo) && (
          <span className="pill">{t("Demonstration listing")}</span>
        )}
        {job.sources.some((source) => source.freshness === "uncertain") && (
          <span className="pill">{t("Freshness uncertain")}</span>
        )}
      </div>
      <p className="muted">
        <PublishedSalary salary={job.salary} />
      </p>
      <div className={styles.links}>
        <Link
          className="button primary"
          prefetch={false}
          href={`/roles/${job.id}/`}
          onNavigate={() => {
            if (search) remember({ id: job.id, search: jobSearchHref(search) });
            onClose();
          }}
        >
          {t("Open public role page")}
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
        {opening && !opening.isDemo && (
          <a
            href={opening.url}
            target="_blank"
            rel="noopener noreferrer"
            className="button secondary"
          >
            {t("View original opening")} <ArrowUpRight size={16} aria-hidden="true" />
            <span className="sr-only">{t("Opens in a new tab")}</span>
          </a>
        )}
      </div>
      {opening?.employerCheck && <EmployerCheckStatus check={opening.employerCheck} />}
      {opening && (
        <OpeningStatus
          shareInCatalog={Boolean(search)}
          job={job}
          sourceId={opening.id}
          onListingCheck={onListingCheck}
          search={search}
        />
      )}
      <p lang={text.lang}>{text.summary}</p>
      {text.reviewedAt && (
        <p className="muted job-translation-note">
          {t("Reviewed translation of the published listing · {date}", {
            date: fmt.date(text.reviewedAt),
          })}
        </p>
      )}
      <details>
        <summary>{t("Prepare for this role")}</summary>
        <div className={styles.links}>
          <Link className="button secondary" prefetch={false} href={`/matches/?job=${job.id}`}>
            {t("Compare with my evidence")}
          </Link>
          <Link className="button secondary" prefetch={false} href={`/learning/?job=${job.id}`}>
            {t("Plan learning for this role")}
          </Link>
          <Link className="button secondary" prefetch={false} href={`/resume/?job=${job.id}`}>
            {t("Review resume for this role")}
          </Link>
          <Link className="button secondary" prefetch={false} href={`/applications/?job=${job.id}`}>
            {t("Prepare a tracking record")}
          </Link>
        </div>
      </details>
      <details>
        <summary>{t("Education, experience and work authorization")}</summary>
        <dl>
          <dt>{t("Work authorization")}</dt>
          <dd>{job.conditions.workAuthorization || t("Unknown / not supplied")}</dd>
          <dt>{t("Education")}</dt>
          <dd>{job.conditions.education || t("Unknown / not supplied")}</dd>
          <dt>{t("Experience")}</dt>
          <dd>
            {job.conditions.experienceYears === null
              ? t("Unknown / not supplied")
              : t("{years} years stated by the source", { years: job.conditions.experienceYears })}
          </dd>
        </dl>
      </details>
      {Boolean(text.responsibilities.length) && (
        <details>
          <summary>{t("Responsibilities")}</summary>
          <ul lang={text.lang}>
            {text.responsibilities.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>
        </details>
      )}
      <details>
        <summary>{t("Sources and freshness")}</summary>
        {job.sources.map((source) => (
          <section key={source.id}>
            <strong>
              {source.publisher} · {source.name}
            </strong>
            {source.isDemo && <p className="pill">{t("Demonstration listing; fictional data")}</p>}
            <p>{source.rightsSummary}</p>
            {source.employerCheck && <EmployerCheckStatus check={source.employerCheck} />}
            <p className="muted">
              {source.freshness === "uncertain"
                ? t("The latest check failed; availability is uncertain.")
                : t("Last observed as active; check the original source before applying.")}{" "}
              {source.lastValidatedAt
                ? t("Last successful validation: {date}.", {
                    date: source.lastValidatedAt.slice(0, 10),
                  })
                : t("Last successful validation: Not yet independently validated.")}
            </p>
            <a className="text-link" href={source.url} target="_blank" rel="noopener noreferrer">
              {t("Visit original source ↗")}
            </a>
          </section>
        ))}
      </details>
      {job.requirements.length > 0 && (
        <>
          <h3 className={styles.count}>
            <ListChecks size={19} aria-hidden="true" />
            {t("Requirements")}
            <small>
              {t("Mandatory")} · {mandatory}/{job.requirements.length}
            </small>
          </h3>
          {job.requirements.map((requirement, index) => (
            <section key={index}>
              <strong>
                {requirement.priority === "mandatory" ? t("Mandatory") : t("Preferred")}
              </strong>
              <p>{requirement.text}</p>
              <div className="tags">
                {requirement.skills.map((skill) => (
                  <span key={skill} className="skill-tag">
                    {skillLabel(
                      skill,
                      labelsForLocale(locale, {
                        en: requirement.skillLabels,
                        zhTw: requirement.skillLabelsZhTw,
                      }),
                    )}
                  </span>
                ))}
              </div>
              {practice && (
                <Link
                  href={requirementPracticeHref(job, index)}
                  className="text-link"
                  target="_blank"
                  rel="noopener noreferrer"
                  prefetch={false}
                >
                  {t("Practice this requirement")} <ArrowUpRight size={16} aria-hidden="true" />
                  <span className="sr-only">
                    {" "}
                    · {index + 1} · {t("Opens in a new tab")}
                  </span>
                </Link>
              )}
            </section>
          ))}
        </>
      )}
      <p className="muted">
        {t(
          "Opening a link or saving this role does not submit an application. No hiring probability is implied. Job version {version}.",
          { version: job.version },
        )}
      </p>
    </dialog>
  );
}
