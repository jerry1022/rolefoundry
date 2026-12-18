import Link from "next/link";
import type { Locale } from "@/lib/i18n";
import { earlyGuideHref } from "@/modules/jobs/early-career";
import { earlyCopy } from "@/modules/jobs/early-copy";
import { remoteGuideHref } from "@/modules/jobs/remote-guide";
import { remoteCopy } from "@/modules/jobs/remote-copy";
import { cityGuideHref, jobCities } from "@/modules/jobs/city-guide";
import { cityCopy } from "@/modules/jobs/city-copy";
import { ArrowUpRight } from "lucide-react";
import type { PublicRolePreview } from "@/modules/jobs/preview";
import { jobSearchHref } from "@/modules/jobs/search-link";
import { widerJobSearch } from "@/modules/jobs/search-recovery";
import { employerStatusLabel } from "../jobs/employer-status-label";

export function OpeningLinks({
  t,
  showVerified,
}: {
  t: (key: string) => string;
  showVerified: boolean;
}) {
  return (
    <div className="button-row">
      <Link prefetch={false} className="text-link" href="/jobs/">
        {t("See the published catalog")}
        <ArrowUpRight size={16} aria-hidden="true" />
      </Link>
      {showVerified && (
        <Link prefetch={false} className="text-link" href="/jobs/companies/">
          {t("Browse by company")}
          <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      )}
      {showVerified && (
        <Link prefetch={false} className="button secondary" href={jobSearchHref(widerJobSearch())}>
          {t("Browse verified roles")}
        </Link>
      )}
    </div>
  );
}

export function OpeningSource({
  job,
  locale,
  t,
}: {
  job: Pick<PublicRolePreview, "source" | "uncertain">;
  locale: string;
  t: (key: string) => string;
}) {
  const { source } = job;
  const date = (value: string) =>
    new Intl.DateTimeFormat(locale, {
      year: "numeric",
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    }).format(Date.parse(value)) + " UTC";
  return (
    <div className="landing-source-info">
      <a
        className="text-link landing-source"
        href={source.url}
        target="_blank"
        rel="noopener noreferrer"
      >
        {t("Source: {publisher}").replace("{publisher}", () => source.publisher)}
      </a>
      {source.recentlyVerified && (
        <p className="skill-tag">{t("Source verified in the past 7 days")}</p>
      )}
      <p className="muted landing-source-date">
        {source.lastValidatedAt ? (
          <time dateTime={source.lastValidatedAt}>
            {t("Last successful validation: {date}.").replace(
              "{date}",
              date(source.lastValidatedAt),
            )}
          </time>
        ) : (
          t("Last successful validation: Not yet independently validated.")
        )}
      </p>
      {job.uncertain && <p className="muted">{t("Freshness uncertain")}</p>}
      {source.employerCheck && (
        <p className={source.employerCheck.status === "not-listed" ? "notice" : "muted"}>
          {employerStatusLabel(source.employerCheck.status, t)}
          {source.employerCheck.checkedAt && (
            <>
              {" "}
              ·{" "}
              <time dateTime={source.employerCheck.checkedAt}>
                {date(source.employerCheck.checkedAt)}
              </time>
            </>
          )}
        </p>
      )}
    </div>
  );
}

export function OpeningPractice({
  job,
  title,
  lang,
  t,
}: {
  job: Pick<PublicRolePreview, "practiceHref">;
  title: string;
  lang: string;
  t: (key: string) => string;
}) {
  if (!job.practiceHref) return null;
  return (
    <Link prefetch={false} className="text-link landing-open-practice" href={job.practiceHref}>
      {t("Practice for this role")}
      <span className="sr-only" lang={lang}>
        {" "}
        · {title}
      </span>
      <ArrowUpRight size={16} aria-hidden="true" />
    </Link>
  );
}

export function CityLinks({ locale }: { locale: Locale }) {
  return (
    <nav className="button-row" aria-label={cityCopy("taipei", locale).guides}>
      <Link className="text-link" prefetch={false} href={remoteGuideHref(locale)}>
        {remoteCopy(locale).title}
        <ArrowUpRight size={16} aria-hidden="true" />
      </Link>
      <Link className="text-link" prefetch={false} href={earlyGuideHref(locale)}>
        {earlyCopy(locale).title}
        <ArrowUpRight size={16} aria-hidden="true" />
      </Link>
      {jobCities.map((city) => (
        <Link className="text-link" key={city} prefetch={false} href={cityGuideHref(city, locale)}>
          {cityCopy(city, locale).title}
          <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      ))}
    </nav>
  );
}
