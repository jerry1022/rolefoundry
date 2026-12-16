import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { courseLessons } from "@/modules/learning/course-lessons";
import {
  courseTrailCourseHref,
  courseTrailHref,
  courseTrailPracticeHref,
  type PublishedCourseTrail,
} from "@/modules/learning/course-trails";
import styles from "./course-trail.module.css";

type Translate = (message: string, vars?: Record<string, string | number>) => string;

export function CourseTrailSummary({
  trail,
  locale,
  t,
  title,
}: {
  trail: PublishedCourseTrail;
  locale: Locale;
  t: Translate;
  title: "h2" | "h3";
}) {
  const lesson = courseLessons[trail.lesson];
  const Heading = title;
  const practice =
    trail.practice.kind === "challenge"
      ? t("Try the one-minute question")
      : t(trail.practice.label);
  return (
    <article className={`panel ${styles.card}`}>
      <p className="eyebrow">DeepLearning.AI</p>
      <Heading>
        <Link href={courseTrailHref(trail, locale)} prefetch={false}>
          {t(trail.hook)}
        </Link>
      </Heading>
      <p>{t(trail.detail)}</p>
      <p className={styles.course} lang="en">
        {trail.course}
        <span lang={locale}> · {t("{minutes} minutes", { minutes: lesson.minutes })}</span>
      </p>
      <div className={styles.actions}>
        <a
          className="button primary"
          href={courseTrailCourseHref(trail, "course_trail")}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t("Study on DeepLearning.AI")}
          <ArrowUpRight size={16} aria-hidden="true" />
          <span className="sr-only">
            {" "}
            · {trail.course} · {t("Opens in a new tab")}
          </span>
        </a>
        <Link className="text-link" href={courseTrailPracticeHref(trail, locale)} prefetch={false}>
          {practice}
          <span className="sr-only"> · {trail.course}</span>
        </Link>
      </div>
    </article>
  );
}
