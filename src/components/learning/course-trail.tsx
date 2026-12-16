"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Copy } from "lucide-react";
import { useI18n, useLocaleChange, type Locale } from "@/lib/i18n";
import { courseDiscussionHref, courseLessons } from "@/modules/learning/course-lessons";
import {
  courseTrailCourseHref,
  courseTrailHref,
  courseTrailIndexHref,
  courseTrailOfficialUrl,
  courseTrailPracticeHref,
  courseTrails,
  type PublishedCourseTrail,
} from "@/modules/learning/course-trails";
import { CourseTrailSummary } from "./course-trail-summary";
import styles from "./course-trail.module.css";

const languageLabels = [
  ["en", "English"],
  ["zh-TW", "繁體中文"],
  ["ja", "日本語"],
] as const;

export function CourseTrailIndex({
  locale,
  initial,
}: {
  locale: Locale;
  initial?: Record<string, string>;
}) {
  const t = useTrailText(locale, initial);
  return (
    <div className={styles.page}>
      <LanguageLinks locale={locale} hrefFor={courseTrailIndexHref} t={t} />
      <div className={styles.intro}>
        <p className="eyebrow">{t("Study trail")}</p>
        <h1>{t("Learn it on DeepLearning.AI. Practice it here.")}</h1>
        <p className="page-description">
          {t(
            "A short official lesson, then an original question. No account. RoleFoundry is independent of DeepLearning.AI.",
          )}
        </p>
      </div>
      <ul className={styles.grid}>
        {courseTrails.map((trail) => (
          <li key={trail.slug}>
            <CourseTrailSummary trail={trail} locale={locale} t={t} title="h2" />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CourseTrailPage({
  trail,
  locale,
  origin,
  initial,
}: {
  trail: PublishedCourseTrail;
  locale: Locale;
  origin: string;
  initial?: Record<string, string>;
}) {
  const t = useTrailText(locale, initial);
  const lesson = courseLessons[trail.lesson];
  const pageUrl = origin + courseTrailHref(trail, locale);
  const official = courseTrailCourseHref(trail, "course_trail");
  const shared = courseTrailCourseHref(trail, "shared_course");
  const discussion = courseDiscussionHref(courseTrailOfficialUrl(trail));
  const practice =
    trail.practice.kind === "challenge"
      ? t("Try the one-minute question")
      : t(trail.practice.label);
  const invitation = `${t(trail.hook)}\n\n${t("Study the lesson on DeepLearning.AI, then try the question on RoleFoundry.")}\n${pageUrl}`;
  const [copied, setCopied] = useState<
    "course" | "invite" | "course-manual" | "invite-manual" | null
  >(null);

  async function copy(value: string, kind: "course" | "invite") {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(kind);
    } catch {
      setCopied(kind === "course" ? "course-manual" : "invite-manual");
    }
  }

  return (
    <article className={styles.page} lang={locale === "zh-TW" ? "zh-Hant" : locale}>
      <LanguageLinks locale={locale} hrefFor={(code) => courseTrailHref(trail, code)} t={t} />
      <div className={styles.intro}>
        <p className="eyebrow">{t("Study trail")}</p>
        <h1 id="trail-title">{t(trail.hook)}</h1>
        <p className="page-description">{t(trail.detail)}</p>
      </div>
      <div className={styles.layout}>
        <div className={styles.story}>
          <h2>{t("What you can say afterward")}</h2>
          <p>{t(trail.proof)}</p>
          <ol className={styles.steps}>
            <li>
              <a href={official} target="_blank" rel="noopener noreferrer">
                {t("Watch the {minutes}-minute lesson", { minutes: lesson.minutes })}
                <span className="sr-only"> · {t("Opens in a new tab")}</span>
              </a>{" "}
              <span lang="en">{lesson.title}</span>
            </li>
            <li>
              <Link href={courseTrailPracticeHref(trail, locale)} prefetch={false}>
                {practice}
              </Link>
            </li>
          </ol>
          <p className={styles.note}>
            {t(
              "Come back after the lesson and try the question. No account, and the answer stays in this browser.",
            )}
          </p>
          <p className={styles.note}>
            {t(
              "RoleFoundry is independent. DeepLearning.AI hosts the lesson. The question on this page is original.",
            )}
          </p>
          <p>
            {t(
              "Send the course link to open DeepLearning.AI directly. Send this page so someone can study there and practice here.",
            )}
          </p>
          <div className={styles.share}>
            <button
              type="button"
              className="button secondary"
              onClick={() => void copy(shared, "course")}
            >
              <Copy size={16} aria-hidden="true" />
              {t("Copy the official course link")}
            </button>
            <button
              type="button"
              className="button secondary"
              onClick={() => void copy(invitation, "invite")}
            >
              <Copy size={16} aria-hidden="true" />
              {t("Invite someone to study")}
            </button>
          </div>
          {copied === "course" && (
            <p role="status">{t("Official course link copied. It opens on DeepLearning.AI.")}</p>
          )}
          {copied === "invite" && (
            <p role="status">{t("Invitation copied. It includes this public page only.")}</p>
          )}
          {copied === "course-manual" && (
            <label className={styles.manual}>
              {t("Copy this official course link")}
              <input
                className="text-input"
                readOnly
                value={shared}
                onFocus={(event) => event.currentTarget.select()}
              />
            </label>
          )}
          {copied === "invite-manual" && (
            <label className={styles.manual}>
              {t("Copy this study invitation")}
              <textarea
                className="text-input"
                readOnly
                rows={4}
                value={invitation}
                onFocus={(event) => event.currentTarget.select()}
              />
            </label>
          )}
          <p>
            <Link className="text-link" href={courseTrailIndexHref(locale)} prefetch={false}>
              {t("Back to study trails")}
            </Link>
          </p>
        </div>
        <aside className={styles.feature} aria-labelledby="trail-course">
          <p className={styles.provider}>DeepLearning.AI</p>
          <h2 id="trail-course" lang="en">
            {trail.course}
          </h2>
          <div className={styles.lesson}>
            <strong>{t("Suggested lesson · {n} min", { n: lesson.minutes })}</strong>
            <span lang="en">{lesson.title}</span>
          </div>
          <a className={styles.visit} href={official} target="_blank" rel="noopener noreferrer">
            {t("Study on DeepLearning.AI")}
            <ArrowUpRight size={18} aria-hidden="true" />
            <span className="sr-only">
              {" "}
              · {trail.course} · {t("Opens in a new tab")}
            </span>
          </a>
          {discussion && (
            <a className={styles.quiet} href={discussion} target="_blank" rel="noopener noreferrer">
              {t("Read this course’s Q&A on DeepLearning.AI")}
              <ArrowUpRight size={16} aria-hidden="true" />
              <span className="sr-only"> · {t("Opens in a new tab")}</span>
            </a>
          )}
        </aside>
      </div>
      <nav className={styles.more} aria-label={t("Other study trails")}>
        {courseTrails
          .filter((item) => item.slug !== trail.slug)
          .map((item) => (
            <Link
              key={item.slug}
              className="text-link"
              href={courseTrailHref(item, locale)}
              prefetch={false}
            >
              {t(item.hook)}
            </Link>
          ))}
      </nav>
    </article>
  );
}

function LanguageLinks({
  locale,
  hrefFor,
  t,
}: {
  locale: Locale;
  hrefFor: (locale: Locale) => string;
  t: (message: string) => string;
}) {
  return (
    <nav className={styles.languages} aria-label={t("Page language")}>
      {languageLabels.map(([code, label]) => (
        <Link
          key={code}
          href={hrefFor(code)}
          hrefLang={code}
          lang={code}
          prefetch={false}
          aria-current={code === locale ? "page" : undefined}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

function useTrailText(locale: Locale, initial?: Record<string, string>) {
  const { t: translate, setLocale } = useI18n();
  const { loading } = useLocaleChange();
  const [opening, setOpening] = useState(true);
  useEffect(() => {
    setLocale(locale, { remember: false });
    setOpening(false);
  }, [locale, setLocale]);
  // Keep the server copy until the locale catalogue finishes loading.
  const starter = initial && (opening || loading === locale) ? initial : undefined;
  return (source: string, vars?: Record<string, string | number>) => {
    const template = starter?.[source];
    if (template === undefined) return translate(source, vars);
    return vars
      ? template.replace(/\{(\w+)\}/g, (token, key: string) => String(vars[key] ?? token))
      : template;
  };
}
