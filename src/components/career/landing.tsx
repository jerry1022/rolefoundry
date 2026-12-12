"use client";
import Link from "next/link";
import { exampleSearchHref } from "@/modules/jobs/search-link";
import { Radar, FileText, MessageSquare, ArrowUpRight } from "lucide-react";
import { useI18n, msg } from "@/lib/i18n";
import type { ReactNode } from "react";
import { CareerOpenings } from "./openings";
import { LandingPractice } from "./landing-practice";
import "./landing.css";
const publicCatalog = process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true";
const steps = [
  {
    title: publicCatalog ? msg("Find roles I can discuss") : msg("Choose a role you can pursue"),
    description: publicCatalog
      ? msg("Choose skills you can show with examples and compare up to three openings.")
      : msg("Check location, salary and requirements against your own constraints."),
    href: publicCatalog ? exampleSearchHref : "/radar/",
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
      "Practice an answer from your own experience and download your next improvement. No account required.",
    ),
    href: "/warmup/",
    icon: MessageSquare,
  },
];
export function CareerLanding({ children }: { children?: ReactNode }) {
  const { t } = useI18n();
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
          {process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" && (
            <p className="muted">
              <Link prefetch={false} href="/request-access/">
                {t("Need an invitation? Request workspace access.")}
              </Link>
            </p>
          )}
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
      <LandingPractice t={t} />
      <div id="openings">{children ?? <CareerOpenings />}</div>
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
