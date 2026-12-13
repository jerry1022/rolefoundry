"use client";

import { ArrowRight, ArrowUpRight, FlaskConical } from "lucide-react";
import Link from "next/link";
import { practiceSources, rolePracticeHref } from "@/modules/learning/role-practice";
import { briefs } from "@/lib/lab-briefs";
import { useI18n } from "@/lib/i18n";
import { getCareerPath, type CareerPathId } from "@/modules/jobs/specializations";
import { labLibraryHref } from "@/modules/learning/lab-quiz";
import { firstCourse, roleCourseHref } from "@/modules/learning/role-finder";
import styles from "./search-path-practice.module.css";

export function SearchPathPractice({ path }: { path: CareerPathId }) {
  const { t, locale } = useI18n();
  const scenario = practiceSources.find((row) => row.path === path);
  const brief = briefs[path];
  const course = new URL(roleCourseHref(path));
  course.searchParams.set("utm_campaign", "search_practice");
  return (
    <section className={styles.practice} aria-labelledby="search-practice-heading">
      <div className={styles.label}>
        <FlaskConical size={17} aria-hidden="true" />
        {t("Portfolio practice")} · {t(getCareerPath(path).title)}
      </div>
      <h3 id="search-practice-heading">{t(brief.title)}</h3>
      <p>{t(brief.task)}</p>
      <div className={styles.actions}>
        <Link href={labLibraryHref(locale, path)} prefetch={false} className="button secondary">
          {t("Try the exercise with sample data")}
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
        {scenario && (
          <Link href={rolePracticeHref(locale, scenario)} prefetch={false} className="text-link">
            {t("Practice with an employer example")}
          </Link>
        )}
        <a href={course.href} target="_blank" rel="noopener noreferrer">
          <span>{t("Study this skill on DeepLearning.AI")}</span>
          <strong lang="en">
            {firstCourse[path].title} <ArrowUpRight size={15} aria-hidden="true" />
          </strong>
          <span className="sr-only">{t("Opens in a new tab")}</span>
        </a>
      </div>
    </section>
  );
}
