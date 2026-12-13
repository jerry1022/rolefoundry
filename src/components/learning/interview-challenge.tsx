"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Check, Copy, Layers, Timer } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { careerWarmup } from "@/lib/career-warmup";
import { courseLessons } from "@/modules/learning/course-lessons";
import {
  challenges,
  challengeCourseHref,
  challengeHref,
  type InterviewChallenge,
} from "@/modules/learning/interview-challenges";
import { prompts } from "./challenge-prompts";
import styles from "./interview-challenge.module.css";

export function ChallengePage({
  item,
  canonical,
}: {
  item: InterviewChallenge;
  canonical: string;
}) {
  const { t } = useI18n();
  const [selected, choose] = useState<number | null>(null);
  const [share, setShare] = useState<"copied" | "manual" | null>(null);
  const content = prompts[item.slug];
  const lesson = courseLessons[item.lesson];
  const exercise = careerWarmup[item.career][item.prompt - 1].exercise;
  const next =
    challenges[(challenges.findIndex((c) => c.slug === item.slug) + 1) % challenges.length];
  const correct = selected === content.answer;

  async function copy() {
    try {
      await navigator.clipboard.writeText(canonical);
      setShare("copied");
    } catch {
      setShare("manual");
    }
  }
  return (
    <article className={styles.wrap} aria-labelledby="challenge-title">
      <div className={styles.bar}>
        <span>
          <Timer size={18} aria-hidden="true" />
          {t("One-minute interview challenge")}
        </span>
        <button type="button" onClick={copy}>
          <Copy size={15} aria-hidden="true" />
          {t("Copy challenge link")}
        </button>
      </div>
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
                href={challengeHref(c)}
                prefetch={false}
                aria-current={c.slug === item.slug ? "page" : undefined}
              >
                {c.topic === "RAG"
                  ? "RAG"
                  : c.topic === "LLM inference"
                    ? t("LLM inference")
                    : t("Prompt engineering")}
              </Link>
            ))}
          </div>
          <h1 id="challenge-title">{t(content.title)}</h1>
          <p id="challenge-scenario">{t(content.scenario)}</p>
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
          {selected !== null && (
            <Link className="text-link" prefetch={false} href={challengeHref(next)}>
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
          </div>
        </aside>
      </div>
      <p className={styles.note}>
        {t(
          "Original RoleFoundry practice. DeepLearning.AI provides the linked course. Check access on the course page.",
        )}
      </p>
    </article>
  );
}
