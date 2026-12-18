"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  ClipboardCheck,
  Download,
  Link2,
  Timer,
} from "lucide-react";
import { useI18n, useLocaleChange, type Locale } from "@/lib/i18n";
import { downloadFile } from "@/lib/download-file";
import { requiredSkillJobsHref } from "@/modules/jobs/search-link";
import { localizedCourseText, type LearningCourse } from "@/modules/learning/model";
import { publicCoursePracticeHref } from "@/modules/learning/course-links";
import { type courseExamples, guideLocales, shareGuide } from "@/modules/learning/course-guide";
import { guideCopy } from "@/modules/learning/course-guide-copy";
import { catalogCourseHref } from "@/modules/learning/course-referral";
import { skillLabel } from "@/modules/skills/model";
import styles from "./course-guide.module.css";

type Props = {
  course: LearningCourse;
  slug: string;
  initial: Locale;
  origin: string;
  matches: ReturnType<typeof courseExamples>;
  partial: boolean;
};

function GuideLink({ href, labels }: { href: string; labels: typeof guideCopy.en }) {
  const [status, setStatus] = useState<"copied" | "manual">();
  return (
    <div className={styles.share}>
      <button
        className="button secondary"
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(href);
            setStatus("copied");
          } catch {
            setStatus("manual");
          }
        }}
      >
        <Link2 size={16} aria-hidden="true" />
        <span aria-live="polite">{status === "copied" ? labels.copied : labels.share}</span>
      </button>
      {status === "manual" && (
        <input
          aria-label={labels.share}
          readOnly
          value={href}
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
    </div>
  );
}

function Notes({
  labels,
  course,
  slug,
}: {
  labels: typeof guideCopy.en;
  course: LearningCourse;
  slug: string;
}) {
  const fields = ["built", "tested", "next"] as const;
  const [notes, setNotes] = useState({ built: "", tested: "", next: "" });
  const paragraphs = fields
    .filter((field) => notes[field].trim())
    .map((field) => labels[field] + "\n" + notes[field].trim());
  return (
    <section className={styles.notes}>
      <h2>{labels.notes}</h2>
      <p>{labels.private}</p>
      {fields.map((field) => (
        <label key={field}>
          {labels[field]}
          <textarea
            rows={3}
            autoComplete="off"
            maxLength={1800}
            value={notes[field]}
            onChange={(event) => setNotes({ ...notes, [field]: event.currentTarget.value })}
          />
        </label>
      ))}
      <button
        type="button"
        disabled={!paragraphs.length}
        className="button primary"
        onClick={() =>
          downloadFile(
            slug + "-notes.txt",
            [course.title, ...paragraphs].join("\n\n"),
            "text/plain;charset=utf-8",
          )
        }
      >
        <Download size={16} aria-hidden="true" />
        {labels.save}
      </button>
    </section>
  );
}

export function CourseGuide({ course, slug, origin, initial, matches, partial }: Props) {
  const { locale: current, setLocale, t } = useI18n();
  const { loading, failed } = useLocaleChange();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setLocale(initial, { remember: false });
    setReady(true);
  }, [initial, setLocale]);
  const locale = !ready || loading === initial || failed === initial ? initial : current;
  const labels = guideCopy[locale];
  const text = localizedCourseText(course, locale);
  const share = shareGuide(origin, slug, guideLocales(course).includes(locale) ? locale : "en");
  const newTab = <span className="sr-only"> · {labels.newTab}</span>;
  return (
    <article className={styles.guide} lang={locale}>
      <div className={styles.row}>
        <Link className="text-link" href="/courses/#course-search" prefetch={false}>
          <ArrowLeft size={16} aria-hidden="true" /> {labels.catalog}
        </Link>
        {ready && <GuideLink key={share} href={share} labels={labels} />}
      </div>
      <header className={styles.hero}>
        <div className={styles.kicker}>
          <BookOpen size={18} aria-hidden="true" />
          {labels.eyebrow} · DeepLearning.AI
        </div>
        <h1 lang="en">{course.title}</h1>
        <p lang={text.lang}>{text.summary}</p>
        <div className={styles.tags}>
          {course.skills.map((skill) => (
            <Link
              key={skill}
              href={requiredSkillJobsHref(skill)}
              prefetch={false}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t(skillLabel(skill))}
              {newTab}
            </Link>
          ))}
        </div>
        <div className={styles.actions}>
          <a
            className="button primary"
            href={catalogCourseHref(course, "course_jobs")}
            target="_blank"
            rel="noopener noreferrer"
          >
            {labels.study}
            <ArrowUpRight size={17} aria-hidden="true" />
            {newTab}
          </a>
          <a className="button secondary" href="#exercise">
            <Timer size={17} aria-hidden="true" />
            {labels.practice} · {course.practice.minutes} {labels.minutes}
          </a>
        </div>
      </header>
      <section className={styles.roles}>
        <div className={styles.row}>
          <h2>{labels.roles}</h2>
          {!partial && matches.jobs > 0 && (
            <strong>
              {matches.employers} {labels.employers} · {matches.jobs} {labels.jobs}
            </strong>
          )}
        </div>
        <p>{partial ? labels.partial : matches.jobs ? labels.about : labels.empty}</p>
        <div className={styles.grid}>
          {matches.examples.map(
            ({
              company,
              title,
              translatedTitle,
              location,
              recent,
              tags,
              href,
              practice,
              lesson,
            }) => (
              <article className={styles.job} key={href}>
                <div>
                  {company}
                  {location && <> · {location}</>}
                </div>
                <h3>
                  <Link href={href} prefetch={false} target="_blank" rel="noopener noreferrer">
                    {(locale === "zh-TW" && translatedTitle) || title}{" "}
                    <ArrowUpRight size={16} aria-hidden="true" />
                    {newTab}
                  </Link>
                </h3>
                {!recent && <small>{labels.older}</small>}
                <div className={styles.tags}>
                  {tags.map((tag) => (
                    <span key={tag.skill}>
                      {(locale === "zh-TW" && tag.zh) || t(tag.en || skillLabel(tag.skill))}
                    </span>
                  ))}
                </div>
                {lesson && (
                  <small>
                    {labels.lesson} · <span lang="en">{lesson.title}</span> · {lesson.minutes}{" "}
                    {labels.minutes}
                  </small>
                )}
                <Link
                  className="text-link"
                  prefetch={false}
                  target="_blank"
                  rel="noopener noreferrer"
                  href={practice + "#course-" + locale}
                >
                  {labels.rehearse} ·{" "}
                  {(locale === "zh-TW" && tags[0].zh) || t(tags[0].en || skillLabel(tags[0].skill))}
                  <span className="sr-only"> · {company}</span>
                  {newTab}
                </Link>
              </article>
            ),
          )}
        </div>
        <Link
          href="/jobs/"
          prefetch={false}
          target="_blank"
          rel="noopener noreferrer"
          className="text-link"
        >
          {labels.browse} <ArrowUpRight size={16} aria-hidden="true" />
          {newTab}
        </Link>
      </section>
      <div className={styles.exercise} id="exercise">
        <section>
          <div className={styles.kicker}>
            <ClipboardCheck size={18} aria-hidden="true" />
            RoleFoundry · {course.practice.minutes} {labels.minutes}
          </div>
          <h2>{labels.project}</h2>
          <p lang={text.lang}>{text.practicePrompt}</p>
          <h3>{labels.check}</h3>
          <p lang={text.lang}>{text.completionCriteria}</p>
          <Link
            href={publicCoursePracticeHref(course) + "#course-" + locale}
            prefetch={false}
            target="_blank"
            rel="noopener noreferrer"
            className="button secondary"
          >
            {labels.warmup}
            <ArrowUpRight size={16} aria-hidden="true" />
            {newTab}
          </Link>
        </section>
        {ready && <Notes course={course} slug={slug} labels={labels} />}
      </div>
    </article>
  );
}
