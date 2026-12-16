import type { Locale } from "@/lib/i18n";
import Link from "next/link";
import { CourseTrailSummary } from "@/components/learning/course-trail-summary";
import { featuredCourseTrails, courseTrailIndexHref } from "@/modules/learning/course-trails";
import styles from "@/components/learning/course-trail.module.css";

type Translate = (message: string, vars?: Record<string, string | number>) => string;

/** Homepage course entry. Hidden with the rest of the public catalog. */
export function LandingCourses({ t, locale }: { t: Translate; locale: Locale }) {
  if (process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true") return null;
  return (
    <section className="landing-trails" aria-labelledby="landing-trails-heading">
      <div className="section-heading">
        <div>
          <h2 id="landing-trails-heading">{t("Learn it on DeepLearning.AI. Practice it here.")}</h2>
          <p>
            {t(
              "A short official lesson, then an original question. No account. RoleFoundry is independent of DeepLearning.AI.",
            )}
          </p>
        </div>
        <Link className="text-link" href={courseTrailIndexHref(locale)} prefetch={false}>
          {t("All study trails")}
        </Link>
      </div>
      <ul className={styles.grid}>
        {featuredCourseTrails.map((trail) => (
          <li key={trail.slug}>
            <CourseTrailSummary trail={trail} locale={locale} t={t} title="h3" />
          </li>
        ))}
      </ul>
    </section>
  );
}
