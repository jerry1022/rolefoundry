"use client";
import Link from "next/link";
import { Radar, FileText, MessageSquare, ArrowUpRight } from "lucide-react";
import { useI18n, msg } from "@/lib/i18n";
import type { PublicRolePreview } from "@/modules/jobs/preview";
import "./landing.css";
const steps = [
  {
    title: msg("Choose a role you can pursue"),
    description: msg("Check location, salary and requirements against your own constraints."),
    href: "/radar/",
    icon: Radar,
  },
  {
    title: msg("Prepare with your own evidence"),
    description: msg(
      "Turn a job description into a checklist and a draft grounded in confirmed resume facts.",
    ),
    href: "/prepare/",
    icon: FileText,
  },
  {
    title: msg("Practice what needs work"),
    description: msg(
      "Revisit a real question, improve your answer and keep the feedback in your workspace.",
    ),
    href: "/feedback/",
    icon: MessageSquare,
  },
];
export function CareerLanding({
  roles = [],
  catalogError = false,
}: {
  roles?: PublicRolePreview[];
  catalogError?: boolean;
}) {
  const { t, locale } = useI18n();
  return (
    <div className="career-landing">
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
              <ArrowUpRight size={17} aria-hidden="true" />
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
            {steps.map((step, index) => {
              const Icon = step.icon;
              return (
                <li key={step.href}>
                  <span className="landing-step-number" aria-hidden="true">
                    {index + 1}
                  </span>
                  <div>
                    <Icon size={21} aria-hidden="true" />
                    <Link prefetch={false} href={step.href}>
                      {t(step.title)}
                    </Link>
                    <p>{t(step.description)}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </aside>
      </section>
      <section id="openings" className="section-block" aria-label={t("Recent published openings")}>
        <div className="section-heading">
          <div>
            <p className="eyebrow">{t("REAL LISTINGS · VISIBLE SOURCES")}</p>
            <h2>{t("Start with an opening.")}</h2>
          </div>
          <Link prefetch={false} className="text-link" href="/jobs/">
            {t("See the published catalog")}
            <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </div>
        {catalogError ? (
          <div className="panel">
            <p role="status">{t("Published roles could not load. Please try again.")}</p>
            <button className="button secondary" onClick={() => location.reload()}>
              {t("Reload catalog")}
            </button>
          </div>
        ) : roles.length ? (
          <div className="landing-role-grid">
            {roles.map((job) => {
              const text =
                  locale === "zh-TW" && job.zhTw
                    ? { ...job.zhTw, lang: "zh-Hant" }
                    : { title: job.title, summary: job.summary, lang: "en" },
                source = job.source;
              return (
                <article className="panel landing-role" key={job.id}>
                  <small>{job.company}</small>
                  <h3>
                    <Link prefetch={false} href={`/roles/${job.id}/`} lang={text.lang}>
                      {text.title}
                    </Link>
                  </h3>
                  <div className="tags">
                    <span className="skill-tag">{job.location || t("Location not specified")}</span>
                    <span className="skill-tag">
                      {job.workplace ? t(job.workplace) : t("Workplace not specified")}
                    </span>
                  </div>
                  <p className="landing-role-summary" lang={text.lang}>
                    {text.summary}
                  </p>
                  {job.uncertain && <p className="muted">{t("Freshness uncertain")}</p>}
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-link landing-source"
                  >
                    {t("Source: {publisher}", { publisher: source.publisher })}
                  </a>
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
            <Link prefetch={false} className="button secondary" href="/prepare/">
              {t("Application preparation")}
            </Link>
          </div>
        )}
      </section>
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
    </div>
  );
}
