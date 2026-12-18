"use client";
import { lazy, Suspense, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  Copy,
  Download,
  Layers,
  Presentation,
  Share2,
  Timer,
} from "lucide-react";
import { useI18n, useLocaleChange } from "@/lib/i18n";
import { careerWarmup } from "@/lib/career-warmup";
import { courseLessons, courseDiscussionHref } from "@/modules/learning/course-lessons";
import {
  challenges,
  challengeCourseHref,
  challengeHref,
  challengePoster,
  type InterviewChallenge,
} from "@/modules/learning/interview-challenges";
import { PythonRetryTrace } from "./python-retry-trace";
import { prompts } from "./challenge-prompts";
import styles from "./interview-challenge.module.css";

import schedule from "./challenge-schedule.module.css";

const StudyGroup = lazy(() => import("./study-group"));
const ChallengeSchedule = lazy(() => import("./challenge-schedule"));
const ChallengeOpenings = lazy(() => import("./challenge-openings"));

export function ChallengePage({
  item,
  origin,
  initial,
}: {
  item: InterviewChallenge;
  origin: string;
  initial?: { locale: "zh-TW" | "ja"; messages: Record<string, string> };
}) {
  const { locale: current, t: translate, setLocale } = useI18n();
  const { loading } = useLocaleChange();
  const [opening, setOpening] = useState(true);
  useEffect(() => {
    setLocale(initial?.locale ?? "en", { remember: false });
    setOpening(false);
  }, [initial, setLocale]);
  // Include the translated question in the initial HTML while the shell loads its catalogue.
  const starter = initial && (opening || loading === initial.locale) ? initial : undefined;
  const locale = starter?.locale ?? current;
  const t: typeof translate = (source, vars) => {
    const label = starter?.messages[source];
    if (!label) return translate(source, vars);
    return label.replace(/\{(\w+)\}/g, (token, key: string) => String(vars?.[key] ?? token));
  };
  const poster = challengePoster(item, locale, origin);
  const canonical = origin + challengeHref(item, locale);
  const [hosting, setHosting] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [showJobs, setShowJobs] = useState(false);
  const [selected, choose] = useState<number | null>(null);
  const [sharing, setSharing] = useState<{
    link: string;
    status: "copied" | "manual" | "invited" | "text";
  } | null>(null);
  const share = sharing?.link === canonical ? sharing.status : null;
  const [nativeShare, setNativeShare] = useState(false);
  useEffect(() => setNativeShare(typeof navigator.share === "function"), []);
  const content = prompts[item.slug];
  const lesson = courseLessons[item.lesson];
  const discussion = courseDiscussionHref(challengeCourseHref(item));
  const exercise = careerWarmup[item.career][item.prompt - 1].exercise;
  const next =
    challenges[(challenges.findIndex((c) => c.slug === item.slug) + 1) % challenges.length];
  const correct = selected === content.answer;

  const invitation = `${t("One-minute interview challenge")} · ${t(content.title)}\n\n${t(content.scenario)}`;
  async function invite() {
    if (nativeShare) {
      try {
        await navigator.share({ title: t(content.title), text: invitation, url: canonical });
        return;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
        setSharing({ link: canonical, status: "text" });
        return;
      }
    }
    try {
      await navigator.clipboard.writeText(invitation + "\n\n" + canonical);
      setSharing({ link: canonical, status: "invited" });
    } catch {
      setSharing({ link: canonical, status: "text" });
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(canonical);
      setSharing({ link: canonical, status: "copied" });
    } catch {
      setSharing({ link: canonical, status: "manual" });
    }
  }
  return (
    <article lang={locale} className={styles.wrap} aria-labelledby="challenge-title">
      <div className={styles.bar}>
        <span>
          <Timer size={18} aria-hidden="true" />
          {t("One-minute interview challenge")}
        </span>
        <div className={styles.share}>
          <button type="button" onClick={copy}>
            <Copy size={15} aria-hidden="true" />
            {t("Copy challenge link")}
          </button>
          <button type="button" onClick={invite}>
            <Share2 size={15} aria-hidden="true" />
            {nativeShare ? t("Challenge a friend") : t("Copy invitation")}
          </button>
        </div>
      </div>
      {share === "invited" && (
        <p role="status">
          {t("Invitation copied. It includes the question and public link only.")}
        </p>
      )}
      {share === "text" && (
        <label className={styles.manual}>
          {t("Copy this invitation")}
          <textarea
            readOnly
            rows={6}
            className="text-input"
            onFocus={(e) => e.currentTarget.select()}
            value={invitation + "\n\n" + canonical}
          />
        </label>
      )}
      {share === "manual" && (
        <label className={styles.manual}>
          {t("Copy this public link")}
          <input
            className="text-input"
            readOnly
            value={canonical}
            onFocus={(e) => e.currentTarget.select()}
          />
        </label>
      )}
      {share === "copied" && <p role="status">{t("Link copied. Your answer stays private.")}</p>}
      <div className={styles.grid}>
        <div className={styles.play}>
          <div className={styles.topics}>
            {challenges.map((c) => (
              <Link
                key={c.slug}
                href={challengeHref(c, locale)}
                prefetch={false}
                aria-current={c.slug === item.slug ? "page" : undefined}
              >
                {c.topic === "RAG" || c.topic === "Python"
                  ? c.topic
                  : c.topic === "LLM inference"
                    ? t("LLM inference")
                    : t("Prompt engineering")}
              </Link>
            ))}
          </div>
          <h1 id="challenge-title">{t(content.title)}</h1>
          <p id="challenge-scenario">{t(content.scenario)}</p>
          {item.slug === "python-retries" && (
            <pre className={styles.python}>
              <code>
                {
                  "seen = {}\nfor key, value in rows:\n    if not seen.get(key):\n        seen[key] = value"
                }
              </code>
            </pre>
          )}
          <div role="group" aria-labelledby="challenge-scenario" className={styles.choices}>
            {content.choices.map((option, index) => (
              <button
                key={index}
                type="button"
                aria-pressed={selected === index}
                onClick={() => choose(index)}
              >
                <span aria-hidden="true">{"ABC"[index]}</span>
                {t(option.label)}
              </button>
            ))}
          </div>
          <div role="status" aria-atomic="true" className={styles.result}>
            {selected !== null && (
              <>
                <strong>
                  {correct ? (
                    <>
                      <Check aria-hidden="true" size={18} />
                      {t("Strong choice")}
                    </>
                  ) : (
                    t("What this misses")
                  )}
                </strong>
                <p>{t(content.choices[selected].feedback)}</p>
              </>
            )}
          </div>
          {selected !== null && item.slug === "python-retries" && <PythonRetryTrace t={t} />}
          {selected !== null && discussion && (
            <div className={styles.followUp}>
              <p>{t(content.followUp)}</p>
              <a className="text-link" href={discussion} target="_blank" rel="noopener noreferrer">
                {t("Read this course’s Q&A on DeepLearning.AI")}{" "}
                <ArrowUpRight aria-hidden="true" size={15} />
                <span className="sr-only">{t("Opens in a new tab")}</span>
              </a>
            </div>
          )}
          {selected !== null && (
            <Link className="text-link" prefetch={false} href={challengeHref(next, locale)}>
              {t("Next challenge")} · {t(prompts[next.slug].title)}{" "}
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          )}
        </div>
        <aside className={styles.study} aria-labelledby="challenge-course">
          <div className={styles.feature}>
            <div className={styles.source}>
              <Layers size={22} aria-hidden="true" />
              DeepLearning.AI
            </div>
            <h2 id="challenge-course" lang="en">
              {item.course}
            </h2>
            <p>{t(content.goal)}</p>
            <div className={styles.lesson}>
              <strong>{t("Suggested lesson · {n} min", { n: lesson.minutes })}</strong>
              <span lang="en">{lesson.title}</span>
            </div>
            <a
              className={styles.visit}
              href={challengeCourseHref(item)}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("View course on DeepLearning.AI")}
              <ArrowUpRight aria-hidden="true" size={18} />
              <span className="sr-only">{t("Opens in a new tab")}</span>
            </a>
          </div>
          <div className={styles.next}>
            <h3>{t("Turn the lesson into an interview example")}</h3>
            {exercise && (
              <Link className="text-link" prefetch={false} href={exercise}>
                {t("Try a related hands-on exercise")}
              </Link>
            )}
            <Link
              className="text-link"
              prefetch={false}
              href={`/warmup/?path=${item.career}&prompt=${item.prompt}`}
            >
              {t("Rehearse a related question")}
            </Link>
            <button
              className={schedule.toggle}
              type="button"
              aria-expanded={planning}
              onClick={() => setPlanning(!planning)}
            >
              <CalendarDays size={18} aria-hidden="true" />
              {t("Plan a study session")}
            </button>
            {planning && (
              <Suspense fallback={<span aria-busy="true">…</span>}>
                <ChallengeSchedule first={item} origin={origin} />
              </Suspense>
            )}
          </div>
        </aside>
      </div>
      <details
        className={styles.openings}
        onToggle={(event) => setShowJobs(event.currentTarget.open)}
      >
        <summary>{t("Where does this skill appear in job requirements?")}</summary>
        {showJobs && (
          <Suspense fallback={<p role="status">{t("Loading published roles…")}</p>}>
            <ChallengeOpenings key={item.slug} topic={item.slug} />
          </Suspense>
        )}
      </details>
      {poster && (
        <section className={styles.group} aria-labelledby="study-group">
          <div>
            <h2 id="study-group">{t("Practice with a study group")}</h2>
            <p>
              {t(
                "Scan the card to answer independently, then compare what evidence would change your minds.",
              )}
            </p>
          </div>
          <div className={styles.host}>
            <button
              className="button secondary"
              type="button"
              aria-haspopup="dialog"
              onClick={() => setHosting(true)}
            >
              <Presentation size={17} aria-hidden="true" />
              {t("Host a three-question session")}
            </button>
            <a className="text-link" download href={poster}>
              <Download size={17} aria-hidden="true" />
              {t("Download question card with QR code")}
            </a>
          </div>
        </section>
      )}
      {hosting && poster && (
        <Suspense fallback={<span aria-busy="true">…</span>}>
          <StudyGroup first={item} origin={origin} dismiss={() => setHosting(false)} />
        </Suspense>
      )}
      <p className={styles.note}>
        {t(
          "Original RoleFoundry practice. DeepLearning.AI provides the linked course. Check access on the course page.",
        )}
      </p>
    </article>
  );
}
