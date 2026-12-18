import type { Locale } from "@/lib/i18n";
import Form from "next/form";
import { ResumeChecklists } from "../jobs/resume-checklists";
import Link from "next/link";
import { challengeHref, challenges } from "@/modules/learning/interview-challenges";
import { courseTrailIndexHref } from "@/modules/learning/course-trails";
import {
  ArrowDown,
  ArrowUpRight,
  ArrowRight,
  Search,
  MapPin,
  Radar,
  FileText,
  AudioLines,
} from "lucide-react";
import { exampleSearchHref } from "@/modules/jobs/search-link";

const catalog = process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true";
const identity = process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true";

/** Shared by the interactive home and the two localized server-rendered entries. */
export function LandingHero({ t, locale }: { t: (key: string) => string; locale: Locale }) {
  const actions = [
    ...(catalog && identity
      ? [
          {
            title: t("Find roles from my examples"),
            detail: t("Paste a few resume lines. Compare matching requirements privately."),
            href: "/resume/",
            Icon: FileText,
          },
        ]
      : []),
    {
      title: catalog ? t("Find roles I can discuss") : t("Choose a role you can pursue"),
      detail: catalog
        ? t("Pick skills you can demonstrate and compare up to three roles.")
        : t("Check location, salary and requirements against your own constraints."),
      href: catalog ? exampleSearchHref : "/radar/",
      Icon: Radar,
    },
    {
      title: t("Practice an interview answer"),
      detail: t("Answer one question, review it and download your notes."),
      href: "/warmup/",
      Icon: AudioLines,
    },
  ];
  return (
    <section className="landing-hero">
      <div className="landing-intro">
        <p className="eyebrow">{t("AI JOB SEARCH · FROM ROLE TO ACTION")}</p>
        <h1>{t("Find AI roles worth your time.")}</h1>
        <p className="page-description">
          {t(
            "Explore openings, check the requirements and practice with examples from your own work.",
          )}
        </p>
        {catalog && (
          <Form
            action="/jobs/"
            role="search"
            aria-label={t("Search published roles")}
            className="landing-search"
            autoComplete="off"
            prefetch={false}
          >
            <label>
              <Search size={19} aria-hidden="true" />
              <span className="sr-only">{t("Search jobs")}</span>
              <input
                name="q"
                type="search"
                maxLength={200}
                placeholder={t("Role, company or skill")}
              />
            </label>
            <label>
              <MapPin size={18} aria-hidden="true" />
              <span className="sr-only">{t("Location")}</span>
              <input name="location" type="search" maxLength={200} placeholder={t("Location")} />
            </label>
            <button type="submit" className="button primary">
              {t("Search jobs")}
              <ArrowRight size={17} aria-hidden="true" />
            </button>
          </Form>
        )}
        <div className="landing-shortcuts">
          {catalog && <ResumeChecklists locale={locale} label={t("Continue saved preparation")} />}
          <a className="text-link" href="#openings">
            {t("Browse roles")} <ArrowDown size={15} aria-hidden="true" />
          </a>
          <Link prefetch={false} className="text-link" href="/prepare/">
            {t("Paste a job description")} <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
          {catalog && (
            <Link className="text-link" href={courseTrailIndexHref(locale)} prefetch={false}>
              {t("Study a DeepLearning.AI lesson")} <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          )}
          {catalog && (
            <Link
              className="text-link"
              href={challengeHref(challenges[0], locale)}
              prefetch={false}
            >
              {t("Try a one-minute AI interview challenge")}{" "}
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>
      <aside className="panel landing-flow" aria-label={t("From a role to your next action")}>
        <p className="eyebrow">{t("TRY WITHOUT SIGNING IN")}</p>
        <ul>
          {actions.map(({ title, detail, href, Icon }) => (
            <li key={href}>
              <span className="landing-step-icon">
                <Icon size={20} aria-hidden="true" />
              </span>
              <div>
                <Link href={href} prefetch={false}>
                  {title}
                </Link>
                <p>{detail}</p>
              </div>
              <ArrowUpRight size={17} aria-hidden="true" />
            </li>
          ))}
        </ul>
        <div className="landing-account">
          <Link prefetch={false} href="/workspace/">
            {t("Open my workspace")}
          </Link>
          {identity && (
            <Link prefetch={false} href="/request-access/">
              {t("Request workspace access")}
            </Link>
          )}
        </div>
      </aside>
    </section>
  );
}
