"use client";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { openingAnchor, useRememberSearch } from "./catalog-return";
import { jobSearchHref } from "@/modules/jobs/search-link";
import { useState, type ReactNode } from "react";
import {
  localizedJobText,
  type jobLevels,
  type JobQuery,
  type PublishedJob,
} from "@/modules/jobs/model";
import { msg, useI18n } from "@/lib/i18n";
import {
  headlineEmployerCheck,
  latestSourceCheck,
  preferredOpeningSource,
} from "@/modules/jobs/source-checks";
import { OpeningStatus } from "./opening-status";
import { JobCardSkills } from "./job-card-skills";
import { EmployerCheckStatus } from "./employer-check-status";

/** Display labels for job levels; the English values remain the filter and API codes. */
export const levelLabels = {
  Intern: msg("Intern"),
  Entry: msg("Entry"),
  Mid: msg("Mid"),
  Senior: msg("Senior"),
  Lead: msg("Lead"),
} satisfies Record<(typeof jobLevels)[number], string>;
const intervalLabels = { hour: msg("hour"), month: msg("month"), year: msg("year") };
export function PublishedSalary({ salary }: { salary: PublishedJob["salary"] }) {
  const { t, fmt } = useI18n();
  if (!salary) return t("Salary undisclosed");
  const lower = salary.min == null ? t("Unknown lower bound") : fmt.number(salary.min);
  const upper = salary.max == null ? t("Unknown upper bound") : fmt.number(salary.max);
  return `${salary.currency} ${lower} – ${upper} / ${t(intervalLabels[salary.interval])}`;
}

export function JobCard({
  job,
  compact = false,
  reviewAction,
  applicationMentions,
  search,
  onListingCheck,
  asOf,
  saved,
  savedHere,
  saveOffer,
  busy,
  onOpen,
  onSave,
  compared,
  compareDisabled,
  onCompare,
}: {
  job: PublishedJob;
  compact?: boolean;
  reviewAction?: ReactNode;
  applicationMentions?: ReactNode;
  search?: JobQuery;
  onListingCheck?: (version: string, listed: boolean) => void;
  asOf?: number | null;
  saved: boolean;
  savedHere?: boolean;
  saveOffer?: ReactNode;
  busy: boolean;
  onOpen: () => void;
  onSave: () => Promise<void>;
  compared?: boolean;
  compareDisabled?: boolean;
  onCompare?: () => void;
}) {
  const { t, locale } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const collapsed = compact && !expanded;
  const text = localizedJobText(job, locale);
  const { salary } = job;
  const lastCheck = latestSourceCheck(job.sources);
  const employerCheck = headlineEmployerCheck(job.sources);
  const opening =
    asOf != null && (!job.expiresAt || Date.parse(job.expiresAt) > asOf)
      ? preferredOpeningSource(job.sources, asOf)
      : undefined;
  // A named zone keeps the SSR date identical to the hydrated browser date.
  const dateFormat = new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  const checkDate = lastCheck ? dateFormat.format(Date.parse(lastCheck)) + " UTC" : null;
  const remember = useRememberSearch();
  const addedAt = Date.parse(job.publishedAt);
  return (
    <article
      data-compact={collapsed || undefined}
      className={`panel catalog-job-card${compared ? " comparison-selected" : ""}`}
    >
      <div className="catalog-card-heading">
        <div>
          <small>{job.company}</small>
          <h3>
            <button
              id={search ? openingAnchor(job.id) : undefined}
              className="catalog-title"
              onClick={onOpen}
              lang={text.lang}
            >
              {text.title}
            </button>
          </h3>
        </div>
        <button
          className="button secondary"
          disabled={busy}
          aria-expanded={saveOffer !== undefined ? Boolean(saveOffer) : undefined}
          aria-label={
            savedHere
              ? t("Manage {title} in this browser", { title: text.title })
              : saved
                ? t("Unsave {title}", { title: text.title })
                : t("Save {title}", { title: text.title })
          }
          onClick={() => void onSave()}
        >
          {savedHere ? t("Saved here") : saved ? t("Saved") : t("Save role")}
        </button>
      </div>
      {saveOffer}
      <div className="tags">
        <span className="skill-tag">
          {job.workplace ? t(job.workplace) : t("Workplace not specified")}
        </span>
        <span className="skill-tag">{job.location || t("Location not specified")}</span>
        {(!collapsed || job.level) && (
          <span className="skill-tag">
            {job.level ? t(levelLabels[job.level]) : t("Level not specified")}
          </span>
        )}
        {job.sources.some((source) => source.isDemo) && (
          <span className="pill">{t("Demonstration listing")}</span>
        )}
        {job.sources.some((source) => source.freshness === "uncertain") && (
          <span className="pill">{t("Freshness uncertain")}</span>
        )}
      </div>
      {search && <JobCardSkills job={job} query={search} />}
      {applicationMentions}
      {!collapsed && <p lang={text.lang}>{text.summary}</p>}
      <div className="catalog-facts">
        {(!collapsed || salary) && (
          <p className="muted">
            <PublishedSalary salary={salary} />
          </p>
        )}
        {!!job.conditions.workAuthorization?.trim() && (
          <p className="muted">
            <strong>{t("Work authorization")}</strong> · {job.conditions.workAuthorization}
          </p>
        )}
        {!collapsed && Number.isFinite(addedAt) && (
          <p className="muted">
            <time dateTime={job.publishedAt}>
              {t("Added to RoleFoundry {date}", { date: dateFormat.format(addedAt) + " UTC" })}
            </time>
          </p>
        )}
        {job.sources.some((source) => !source.isDemo) && (
          <p className="muted catalog-source-check">
            {lastCheck ? (
              <time dateTime={lastCheck}>
                {t("Last successful validation: {date}.", { date: checkDate! })}
              </time>
            ) : collapsed ? (
              t("Not independently validated")
            ) : (
              t("Last successful validation: Not yet independently validated.")
            )}
          </p>
        )}
        {opening && search && (
          <OpeningStatus
            shareInCatalog
            key={job.versionId + opening.id + opening.url}
            job={job}
            sourceId={opening.id}
            search={search}
            onListingCheck={onListingCheck}
          />
        )}
      </div>
      {employerCheck && <EmployerCheckStatus check={employerCheck} />}
      {!collapsed && (
        <small>
          {job.sources.length === 1
            ? t("{count} permitted source · Requirements distinguish mandatory from preferred.", {
                count: job.sources.length,
              })
            : t("{count} permitted sources · Requirements distinguish mandatory from preferred.", {
                count: job.sources.length,
              })}
        </small>
      )}
      <div className="catalog-card-actions">
        {onCompare && (
          <label className="catalog-compare-toggle">
            <input
              type="checkbox"
              checked={compared ?? false}
              disabled={compareDisabled}
              onChange={onCompare}
              aria-label={t("Compare {title}", { title: text.title })}
            />
            {compact ? t("Compare") : t("Add to comparison")}
          </label>
        )}
        {reviewAction}
        {compact && (
          <button
            type="button"
            className="catalog-summary-toggle"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {t("Summary")}
            <span className="sr-only"> · {text.title}</span>
            <ChevronDown size={14} aria-hidden="true" />
          </button>
        )}
        <Link
          className="text-link"
          prefetch={false}
          href={`/roles/${job.id}/`}
          onNavigate={() => {
            if (search) remember({ id: job.id, search: jobSearchHref(search) });
          }}
        >
          {compact ? t("Role details") : t("Full role details and sources")}
        </Link>
      </div>
    </article>
  );
}
