import "server-only";
import Link from "next/link";
import { exampleSearchHref } from "@/modules/jobs/search-link";
import { Suspense } from "react";
import { connection } from "next/server";
import { Radar, FileText, MessageSquare } from "lucide-react";
import { zhTW } from "@/lib/messages/zh-TW/index";
import { ja } from "@/lib/messages/ja/index";
import type { Locale } from "@/lib/i18n";
import { homeLocalePaths } from "@/lib/home-locales";
import { homeRolePreviews } from "@/modules/jobs/home-preview";
import { OpeningLinks, OpeningPractice, OpeningSource } from "./opening-source";
import { LocaleHomeLinks } from "./locale-home-links";
import { LandingPractice } from "./landing-practice";
import "./landing.css";
type HomeLocale = Exclude<Locale, "en">;
function translator(locale: HomeLocale) {
  const messages = locale === "ja" ? ja : zhTW;
  return (source: string) => messages[source] ?? source;
}
export function LocalizedCareerHome({ locale }: { locale: HomeLocale }) {
  const t = translator(locale);
  const steps = [
    {
      title: t("Find roles I can discuss"),
      description: t("Choose skills you can show with examples and compare up to three openings."),
      href: exampleSearchHref,
      Icon: Radar,
    },
    {
      title: t("Prepare with your own evidence"),
      description: t(
        "Turn a job description into a checklist and a draft grounded in confirmed resume facts.",
      ),
      href: "/prepare/",
      Icon: FileText,
    },
    {
      title: t("Practice what needs work"),
      description: t(
        "Practice an answer from your own experience and download your next improvement. No account required.",
      ),
      href: "/warmup/",
      Icon: MessageSquare,
    },
  ];
  return (
    <div className="career-landing" lang={locale === "zh-TW" ? "zh-Hant" : "ja"}>
      <section className="landing-hero">
        <div className="landing-intro">
          <p className="eyebrow">{t("AI JOB SEARCH · FROM ROLE TO ACTION")}</p>
          <h1>{t("Find AI roles worth your time.")}</h1>
          <p className="page-description">
            {t(
              "Start with a real opening or paste a job description. Build an application from your own evidence, then practice what needs work.",
            )}
          </p>
          <div className="button-row">
            <a className="button primary" href="#openings">
              {t("Browse roles")}
            </a>
            <Link prefetch={false} className="button secondary" href="/prepare/">
              {t("Paste a job description")}
            </Link>
          </div>
          <p className="landing-access">
            {t(
              "Browse openings and preview JD preparation without an account. Sign in when you want to save your work.",
            )}
          </p>
          <p className="muted">
            {t("Already using RoleFoundry?")}{" "}
            <Link prefetch={false} href="/workspace/">
              {t("Open my workspace")}
            </Link>
          </p>
        </div>
        <aside className="panel landing-flow" aria-label={t("From a role to your next action")}>
          <p className="eyebrow">{t("ONE ROLE. A CLEAR NEXT STEP.")}</p>
          <ol>
            {steps.map(({ title, description, href, Icon }, i) => (
              <li key={href}>
                <span className="landing-step-number" aria-hidden="true">
                  {i + 1}
                </span>
                <div>
                  <Icon size={21} aria-hidden="true" />
                  <Link prefetch={false} href={href}>
                    {title}
                  </Link>
                  <p>{description}</p>
                </div>
              </li>
            ))}
          </ol>
        </aside>
      </section>
      <LandingPractice t={t} />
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
