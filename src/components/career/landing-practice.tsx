import { rolePracticeHref } from "@/modules/learning/role-practice";
import type { Locale } from "@/lib/i18n";
import { roleFinderHref } from "@/modules/learning/role-finder";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { agentEvaluationPracticeHref, sqlJoinPracticeHref } from "@/modules/learning/course-links";
import { ragPortfolioPathHref } from "@/modules/learning/rag-portfolio-path";
import { courseProjectPickerHref } from "@/modules/learning/course-work-samples";

export function LandingPractice({ t, locale }: { t: (message: string) => string; locale: Locale }) {
  if (process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true") return null;
  const exercises = [
    {
      path: ragPortfolioPathHref,
      title: t("Build a RAG portfolio project"),
      description: t("Compare retrieval results and explain one failure."),
    },
    {
      path: agentEvaluationPracticeHref,
      title: t("Practice evaluating AI agents"),
      description: t("Find the first error in a tool trace."),
    },
    {
      path: sqlJoinPracticeHref,
      title: t("Practice validating a SQL join"),
      description: t("Catch duplicate rows and unmatched keys."),
    },
  ];
  return (
    <section className="landing-practice" aria-labelledby="landing-practice-heading">
      <div className="section-heading">
        <h2 id="landing-practice-heading">{t("Try a hands-on exercise")}</h2>
        <div className="landing-practice-links">
          <Link className="text-link" href={roleFinderHref(locale)} prefetch={false}>
            {t("Which AI role should I try?")}
          </Link>
          <Link className="text-link" href={rolePracticeHref(locale)} prefetch={false}>
            {t("Try 9 interview questions and get a practice report")}
          </Link>
          <Link className="text-link" href={courseProjectPickerHref} prefetch={false}>
            {t("Browse interview projects")}
          </Link>
          <Link className="text-link" href="/courses/" prefetch={false}>
            {t("Course resources")}
          </Link>
        </div>
      </div>
      <ul className="landing-role-grid">
        {exercises.map(({ path, title, description }) => (
          <li key={path}>
            <Link className="panel landing-practice-link" href={path} prefetch={false}>
              <strong>{title}</strong>
              <ArrowUpRight size={17} aria-hidden="true" />
              <span className="muted">{description}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
