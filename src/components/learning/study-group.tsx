"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowRight, ArrowUpRight, Copy, Pause, Play, RotateCcw, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import {
  challenges,
  challengeHref,
  challengeCourseHref,
  challengePoster,
  type InterviewChallenge,
} from "@/modules/learning/interview-challenges";
import { prompts } from "./challenge-prompts";
import styles from "./study-group.module.css";

export default function StudyGroup({
  first,
  origin,
  dismiss,
}: {
  first: InterviewChallenge;
  origin: string;
  dismiss: () => void;
}) {
  const { t, locale } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const start = challenges.findIndex((item) => item.slug === first.slug);
  const rounds = challenges.map((_, i) => challenges[(start + i) % challenges.length]);
  const [index, setIndex] = useState(0);
  const [copied, setCopied] = useState<"done" | "manual">();
  const handout = rounds
    .map(
      (item, n) =>
        `${n + 1}. ${t(prompts[item.slug].scenario)}\n${origin + challengeHref(item, locale)}`,
    )
    .join("\n\n");
  async function copy() {
    try {
      await navigator.clipboard.writeText(handout);
      setCopied("done");
    } catch {
      setCopied("manual");
    }
  }
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);
  function finish() {
    dialog.current?.close();
    dismiss();
  }
  const item = rounds[index];
  return (
    <dialog
      ref={dialog}
      className={styles.stage}
      aria-labelledby="study-heading"
      onCancel={finish}
    >
      <div className={styles.bar}>
        <strong>RoleFoundry</strong>
        <button type="button" aria-label={t("End study session")} onClick={finish}>
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      <Round
        key={item.slug}
        item={item}
        origin={origin}
        index={index}
        advance={index === rounds.length - 1 ? finish : () => setIndex(index + 1)}
      />
      <div className={styles.share}>
        <button type="button" onClick={copy}>
          <Copy size={17} aria-hidden="true" />
          {t("Copy all three questions and links")}
        </button>
        {copied === "done" && (
          <span role="status">{t("Three questions copied without answers.")}</span>
        )}
        {copied === "manual" && (
          <label>
            {t("Copy the three public questions below")}
            <textarea readOnly rows={6} value={handout} onFocus={(e) => e.currentTarget.select()} />
          </label>
        )}
      </div>
    </dialog>
  );
}

function Round({
  item,
  origin,
  index,
  advance,
}: {
  item: InterviewChallenge;
  origin: string;
  index: number;
  advance: () => void;
}) {
  const { t, locale } = useI18n();
  const title = useRef<HTMLHeadingElement>(null);
  const [left, setLeft] = useState(60000);
  const [deadline, runUntil] = useState<number | null>(null);
  const [reveal, setReveal] = useState(false);
  const seconds = Math.ceil(left / 1000);
  const running = deadline !== null;
  const question = prompts[item.slug];
  const answer = question.choices[question.answer];
  const qr = challengePoster(item, locale, origin)?.replace(/\.jpg$/, ".svg");
  useEffect(() => {
    if (index > 0) title.current?.focus();
  }, [index]);
  useEffect(() => {
    if (deadline === null) return;
    const tick = () => {
      const remaining = Math.max(0, deadline - performance.now());
      setLeft(remaining);
      if (!remaining) runUntil(null);
    };
    const id = window.setInterval(tick, 150);
    return () => window.clearInterval(id);
  }, [deadline]);
  function toggle() {
    if (deadline !== null) {
      setLeft(Math.max(0, deadline - performance.now()));
      runUntil(null);
    } else runUntil(performance.now() + left);
  }
  function reset() {
    setLeft(60000);
    runUntil(null);
    setReveal(false);
  }
  return (
    <div className={styles.content}>
      <div className={styles.main}>
        <p className={styles.eyebrow}>
          {t("Study group · Round {n} of {total}", { n: index + 1, total: challenges.length })}
        </p>
        <h2 tabIndex={-1} id="study-heading" ref={title}>
          {t(question.scenario)}
        </h2>
        <ol type="A">
          {question.choices.map((choice, i) => (
            <li key={i} data-answer={reveal && i === question.answer}>
              {t(choice.label)}
            </li>
          ))}
        </ol>
        {reveal ? (
          <section className={styles.solution} aria-live="polite">
            <strong>
              {"ABC"[question.answer]} · {t(answer.label)}
            </strong>
            <p>{t(answer.feedback)}</p>
            <p>{t(question.followUp)}</p>
            <a
              href={challengeCourseHref(item, "study_group")}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span lang="en">DeepLearning.AI · {item.course}</span>
              <ArrowUpRight size={19} aria-hidden="true" />
              <span className="sr-only">{t("Opens in a new tab")}</span>
            </a>
          </section>
        ) : (
          <div className={styles.clock}>
            <span role="timer" aria-label={t("One minute per question")}>
              {seconds === 60 ? "1:00" : "0:" + String(seconds).padStart(2, "0")}
            </span>
            <button type="button" disabled={!left} onClick={toggle}>
              {running ? (
                <Pause size={17} aria-hidden="true" />
              ) : (
                <Play size={17} aria-hidden="true" />
              )}
              {running ? t("Pause timer") : left === 60000 ? t("Start timer") : t("Resume timer")}
            </button>
            {!left && <p role="status">{t("Discuss your reasoning now.")}</p>}
          </div>
        )}
        <div className={styles.controls}>
          <button
            type="button"
            className={styles.primary}
            onClick={
              reveal
                ? advance
                : () => {
                    runUntil(null);
                    setReveal(true);
                  }
            }
          >
            {reveal
              ? index === challenges.length - 1
                ? t("End study session")
                : t("Next round")
              : t("Reveal the reasoning")}
            <ArrowRight size={17} aria-hidden="true" />
          </button>
          <button type="button" onClick={reset}>
            <RotateCcw size={16} aria-hidden="true" />
            {t("Reset timer")}
          </button>
        </div>
      </div>
      <div className={styles.scan}>
        {qr && <Image alt="" unoptimized width={280} height={280} src={qr} />}
        <p>{t("Scan to try this question on your own device. Answers stay on each device.")}</p>
        <a href={challengeHref(item, locale)} target="_blank" rel="noopener noreferrer">
          {t("Open this round’s question")} <ArrowUpRight size={17} aria-hidden="true" />
          <span className="sr-only">{t("Opens in a new tab")}</span>
        </a>
      </div>
    </div>
  );
}
