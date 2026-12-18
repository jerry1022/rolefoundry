import "server-only";
import Link from "next/link";
import { LandingHero } from "./landing-hero";
import { Suspense } from "react";
import { connection } from "next/server";
import { zhTW } from "@/lib/messages/zh-TW/index";
import { ja } from "@/lib/messages/ja/index";
import type { Locale } from "@/lib/i18n";
import { homeLocalePaths } from "@/lib/home-locales";
import { SearchHighlights } from "./search-highlights";
import { homeRolePreviews, homeSearchSummary } from "@/modules/jobs/home-preview";
import { CityLinks, OpeningLinks, OpeningPractice, OpeningSource } from "./opening-source";
import { LocaleHomeLinks } from "./locale-home-links";
import { LandingPractice } from "./landing-practice";
import { LandingCourses } from "./landing-courses";
import "./landing.css";
type HomeLocale = Exclude<Locale, "en">;
function translator(locale: HomeLocale) {
  const messages = locale === "ja" ? ja : zhTW;
  return (source: string) => messages[source] ?? source;
}
export function LocalizedCareerHome({ locale }: { locale: HomeLocale }) {
  const t = translator(locale);
  return (
    <div className="career-landing" lang={locale === "zh-TW" ? "zh-Hant" : "ja"}>
      <LandingHero t={t} locale={locale} />
      <Suspense fallback={<SearchHighlights t={t} locale={locale} />}>
        <LocalizedHighlights locale={locale} />
      </Suspense>
      <LandingCourses t={t} locale={locale} />
      <LandingPractice t={t} locale={locale} />
      <div id="openings">
        <Suspense
          fallback={
            <section className="section-block" aria-busy="true">
              <h2>{t("Start with an opening.")}</h2>
              <p role="status">{t("Loading published openings…")}</p>
              <a className="text-link" href="/jobs/">
                {t("See the published catalog")}
              </a>
            </section>
          }
        >
          <LocalizedOpenings locale={locale} />
        </Suspense>
      </div>
      <section className="panel landing-next">
        <div>
          <h2>{t("Have a job description already?")}</h2>
          <p>
            {t(
              "See what the role asks for, which confirmed facts support it, and what you still need to prepare.",
            )}
          </p>
        </div>
        <Link prefetch={false} className="button primary" href="/prepare/">
          {t("Build my preparation plan")}
        </Link>
      </section>
      <LocaleHomeLinks locale={locale} />
    </div>
  );
}
async function LocalizedHighlights({ locale }: { locale: HomeLocale }) {
  await connection();
  return (
    <SearchHighlights t={translator(locale)} locale={locale} summary={await homeSearchSummary()} />
  );
}

async function LocalizedOpenings({ locale }: { locale: HomeLocale }) {
  await connection();
  const t = translator(locale);
  let roles: Awaited<ReturnType<typeof homeRolePreviews>> = [],
    failed = false;
  try {
    roles = await homeRolePreviews();
  } catch {
    failed = true;
  }
  return (
    <section
      className="section-block"
      aria-busy="false"
      aria-label={t("Recently added to RoleFoundry")}
    >
      <div className="section-heading">
        <div>
          <p className="eyebrow">{t("Recently added to RoleFoundry")}</p>
          <h2>{t("Start with an opening.")}</h2>
        </div>
        <OpeningLinks t={t} showVerified />
      </div>
      <CityLinks locale={locale} />
      {failed ? (
        <div className="panel">
          <p role="status">{t("Published roles could not load. Please try again.")}</p>
          <a className="button secondary" href={homeLocalePaths[locale]}>
            {t("Reload catalog")}
          </a>
        </div>
      ) : roles.length ? (
        <div className="landing-role-grid">
          {roles.map((job) => {
            const reviewed = locale === "zh-TW" ? job.zhTw : null;
            return (
              <article className="panel landing-role" key={job.id}>
                <small>{job.company}</small>
                <h3>
                  <Link
                    prefetch={false}
                    href={`/roles/${job.id}/`}
                    lang={reviewed ? "zh-Hant" : "en"}
                  >
                    {reviewed?.title ?? job.title}
                  </Link>
                </h3>
                <div className="tags">
                  <span className="skill-tag">{job.location || t("Location not specified")}</span>
                  <span className="skill-tag">
                    {job.workplace ? t(job.workplace) : t("Workplace not specified")}
                  </span>
                </div>
                {reviewed && (
                  <p lang="zh-Hant" className="landing-role-summary">
                    {reviewed.summary}
                  </p>
                )}
                <OpeningSource job={job} locale={locale} t={t} />
                <OpeningPractice
                  job={job}
                  title={reviewed?.title ?? job.title}
                  lang={reviewed ? "zh-Hant" : "en"}
                  t={t}
                />
              </article>
            );
          })}
        </div>
      ) : (
        <div className="panel">
          <p>
            {t(
              "No roles in this preview. Browse the catalog for current listings, or bring a job description of your own.",
            )}
          </p>
          <Link prefetch={false} href="/prepare/">
            {t("Application preparation")}
          </Link>
        </div>
      )}
    </section>
  );
}
