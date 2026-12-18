"use client";
import Link from "next/link";
import { LandingHero } from "./landing-hero";
import { useI18n } from "@/lib/i18n";
import type { ReactNode } from "react";
import { CareerOpenings } from "./openings";
import { LandingPractice } from "./landing-practice";
import { LandingCourses } from "./landing-courses";
import "./landing.css";
export function CareerLanding({
  children,
  highlights,
}: {
  children?: ReactNode;
  highlights?: ReactNode;
}) {
  const { t, locale } = useI18n();
  return (
    <div className="career-landing">
      <LandingHero t={t} locale={locale} />
      {highlights}
      <LandingCourses t={t} locale={locale} />
      <LandingPractice t={t} locale={locale} />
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
