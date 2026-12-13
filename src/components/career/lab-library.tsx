"use client";

import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type { StudyDrafts, StudyNotes } from "@/modules/learning/case-study";
import Link from "next/link";
import {
  Presentation,
  ArrowRight,
  ArrowUpRight,
  Copy,
  FlaskConical,
  CheckCircle2,
  Search,
} from "lucide-react";
import { useI18n, useLocaleChange, type Locale } from "@/lib/i18n";
import { careerPathIds, type CareerPathId } from "@/lib/career-paths";
import { firstCourse, roleCourseHref, roleFinderHref } from "@/modules/learning/role-finder";
import { labLibraryHref, sharedLab } from "@/modules/learning/lab-quiz";
import { briefs } from "@/lib/lab-briefs";
import RoleLab, { LabTable } from "./role-lab";
import { quiz } from "./lab-questions";
import frame from "./role-finder.module.css";
import styles from "./lab-library.module.css";

const LabExperiment = lazy(() => import("./lab-experiment"));

export function LabLibrary({
  initial,
  origin,
  messages,
}: {
  initial: Locale;
  origin: string;
  messages?: Record<string, string>;
}) {
  const { locale: current, setLocale, t: translate } = useI18n();
  const { loading } = useLocaleChange();
  const [drafts, setDrafts] = useState<StudyDrafts>({});
  const [ready, setReady] = useState(false);
  const [id, select] = useState<CareerPathId>(careerPathIds[0]);
  const heading = useRef<HTMLHeadingElement>(null);
  const move = useRef(false);
  useEffect(() => {
    setLocale(initial, { remember: false });
    const read = () => select(sharedLab(window.location.hash) ?? careerPathIds[0]);
    read();
    setReady(true);
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [initial, setLocale]);
  useEffect(() => {
    if (move.current) {
      heading.current?.focus();
      move.current = false;
    }
  }, [id]);
  function pick(next: CareerPathId) {
    if (next === id) {
      heading.current?.focus();
      return;
    }
    window.history.replaceState(null, "", window.location.pathname + "#lab=" + next);
    move.current = true;
    select(next);
  }
  const starting = !ready || loading === initial;
  const locale = starting ? initial : current;
  const t = (s: string) => (starting ? (messages?.[s] ?? s) : translate(s));
  const n = careerPathIds.indexOf(id);
  return (
    <article className={frame.shell} lang={locale} aria-labelledby="lab-title">
      <header className={frame.banner}>
        <div className={frame.brand}>
          <FlaskConical size={21} aria-hidden="true" />
          {t("Portfolio practice")}
        </div>
        <h1 id="lab-title">{t("10 AI portfolio projects to try in your browser")}</h1>
        <p>
          {t(
            "Read a small dataset, make a decision and see the reasoning. Take the CSV or Python notebook and study the skill on DeepLearning.AI.",
          )}
        </p>
      </header>
      <div className={styles.layout}>
        <div className={styles.list}>
          <h2>{t("Choose a case")}</h2>
          <div className={styles.rail}>
            {careerPathIds.map((v, index) => (
              <button type="button" key={v} aria-pressed={id === v} onClick={() => pick(v)}>
                <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                {t(briefs[v].title)}
              </button>
            ))}
          </div>
          <select
            value={id}
            aria-label={t("Choose a case")}
            onChange={(event) => {
              const next = careerPathIds.find((x) => x === event.target.value);
              if (next) pick(next);
            }}
          >
            {careerPathIds.map((v, i) => (
              <option key={v} value={v}>
                {i + 1} · {t(briefs[v].title)}
              </option>
            ))}
          </select>
          {origin === "https://rolefoundry.vercel.app" && (
            <a
              className={styles.workshop}
              href={`/portfolio-labs/workshop/${locale.toLowerCase()}.html#lab=${id}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Presentation size={20} aria-hidden="true" />
              <span>
                {t("Lead a study group")}
                <small>
                  {t(
                    "10 timed cases with QR codes. Print the questions or save the slides for offline use.",
                  )}
                </small>
              </span>
              <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          )}
        </div>
        <section className={styles.content}>
          <div className={styles.intro}>
            <h2 id="case-title" ref={heading} tabIndex={-1}>
              {t(briefs[id].title)}
            </h2>
            <p>
              {t(
                "These rows are fictional. Label your results as practice and explain what you changed.",
              )}
            </p>
          </div>
          <LabTable id={id} title={t(briefs[id].title)} />
          <Attempt
            key={id + locale}
            id={id}
            t={t}
            locale={locale}
            origin={origin}
            drafts={drafts[id]}
            update={(index, notes) =>
              setDrafts((current) => ({
                ...current,
                [id]: { ...current[id], [index]: notes },
              }))
            }
            next={() => pick(careerPathIds[(n + 1) % careerPathIds.length])}
          />
        </section>
      </div>
    </article>
  );
}
function Attempt({
  id,
  t,
  locale,
  origin,
  drafts,
  update,
  next,
}: {
  id: CareerPathId;
  t: (s: string) => string;
  locale: Locale;
  origin: string;
  drafts: StudyDrafts[CareerPathId];
  update: (index: 0 | 1, notes: StudyNotes) => void;
  next: () => void;
}) {
  const [experiment, open] = useState(false);
  const [choice, choose] = useState<number>();
  const [copied, copy] = useState<"yes" | "manual">();
  const { question, choices, answer, reason } = quiz[id];
  const right = choice === answer;
  const url = origin + labLibraryHref(locale, id);
  const course = new URL(roleCourseHref(id));
  course.searchParams.set("utm_campaign", "portfolio_quiz");
  course.searchParams.set("utm_content", id);
  async function share() {
    try {
      await navigator.clipboard.writeText(url);
      copy("yes");
    } catch {
      copy("manual");
    }
  }
  return (
    <>
      <div className={styles.attempt}>
        <fieldset>
          <legend>{t(question)}</legend>
          <div className={styles.options}>
            {choices.map((value, i) => (
              <button
                type="button"
                key={value}
                aria-pressed={choice === i}
                onClick={() => choose(i)}
              >
                {t(value)}
              </button>
            ))}
          </div>
        </fieldset>
        <div role="status">
          {choice !== undefined && (
            <div className={styles.insight} data-correct={right}>
              <strong>
                {right ? (
                  <CheckCircle2 size={18} aria-hidden="true" />
                ) : (
                  <Search size={18} aria-hidden="true" />
                )}
                {right ? t("That matches the data.") : t("Check the evidence again.")}
              </strong>
              <p>{t(reason)}</p>
            </div>
          )}
        </div>
        {choice !== undefined && (
          <a className={styles.course} href={course.href} rel="noopener noreferrer" target="_blank">
            <span>
              {t("Study this skill on DeepLearning.AI")}
              <strong lang="en">{firstCourse[id].title}</strong>
            </span>
            <ArrowUpRight size={22} aria-hidden="true" />
          </a>
        )}
        {choice !== undefined && (
          <details
            className={styles.trial}
            onToggle={(event) => {
              if (event.currentTarget.open) open(true);
            }}
          >
            <summary>
              <span>{t("What if you changed one thing?")}</span>
              <small className={styles.description}>
                {t(
                  "Write a decision, a limitation and a next test. Save a printable page to discuss in interviews.",
                )}
              </small>
            </summary>
            {experiment && (
              <Suspense fallback={<span aria-busy="true">…</span>}>
                <LabExperiment
                  drafts={drafts}
                  update={update}
                  id={id}
                  title={t(briefs[id].title)}
                  url={url}
                  course={course.href}
                />
              </Suspense>
            )}
          </details>
        )}
        <div className={styles.actions}>
          <button type="button" onClick={share}>
            <Copy size={16} aria-hidden="true" />
            {t("Copy a link to this case")}
          </button>
          <button type="button" onClick={next}>
            {t("Try another case")}
            <ArrowRight size={17} aria-hidden="true" />
          </button>
        </div>
        {copied === "yes" && <p role="status">{t("Case link copied without your answer.")}</p>}
        {copied === "manual" && (
          <label>
            {t("Share this case")}
            <input readOnly value={url} onFocus={(event) => event.currentTarget.select()} />
          </label>
        )}
      </div>
      <details className={styles.export}>
        <summary>{t("Turn this into a project")}</summary>
        <RoleLab id={id} origin={origin} compact />
      </details>
      <Link className={styles.guide} prefetch={false} href={roleFinderHref(locale, id)}>
        {t("See the career guide")}
        <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </>
  );
}
