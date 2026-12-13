"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { ChevronDown, Timer } from "lucide-react";
import { loadMessages, locales, msg, translate, useI18n, type Locale } from "@/lib/i18n";
import { downloadFile } from "@/lib/download-file";
import { requirementWorkshop } from "@/lib/requirement-workshops";
import { workSampleCopy } from "@/lib/course-work-sample-copy";
import {
  courseWorkSamplePageHref,
  courseWorkSamplesForRequirement,
} from "@/modules/learning/course-work-samples";
import type { RequirementEvidence } from "@/modules/outcomes/planner";
import { GuardedLink as Link } from "../ui/navigation-guard";
import { RehearsalCourses } from "./preparation-learning";
import { relatedChallenge } from "@/modules/learning/related-challenge";
import { RelatedChallenge } from "../learning/related-challenge";
import styles from "./requirement-rehearsal.module.css";

const languageNames: Record<Locale, string> = { en: "English", "zh-TW": "繁體中文", ja: "日本語" };

const cues = [
  msg("15 sec · What was the goal and what constrained you?"),
  msg("30 sec · What did you do yourself, and why this approach?"),
  msg("15 sec · What did you observe, and what remains uncertain?"),
];

function followUpFor({ skillIds }: RequirementEvidence) {
  if (skillIds.includes("sql"))
    return msg("How did you check for missing or duplicated rows in the result?");
  if (skillIds.includes("rag"))
    return msg("How did you tell a retrieval error from an answer that ignored the evidence?");
  if (skillIds.includes("python"))
    return msg("Which input broke your code, and how did you make sure the fix held?");
  if (skillIds.includes("evaluation"))
    return msg("What baseline did you use, and where did the comparison break down?");
  if (skillIds.includes("product"))
    return msg("What user behavior would make you reconsider the decision?");
  return msg("What would have changed your decision, and what evidence would you need?");
}

export function RequirementRehearsal({
  ref,
  requirements,
  catalog,
}: {
  ref: Ref<(start: number) => void>;
  requirements: RequirementEvidence[];
  catalog: boolean;
}) {
  const { t, fmt, locale } = useI18n();
  const [language, setLanguage] = useState<Locale | null>(null);
  const [showTranslation, setShowTranslation] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const lastRequest = useRef(0);
  const practiceLocale = language ?? locale;
  const bilingual = showTranslation && practiceLocale !== locale;

  async function chooseLanguage(next: Locale | null) {
    const request = ++lastRequest.current;
    setLoading(true);
    setFailed(false);
    try {
      if (next) await loadMessages(next);
      if (request === lastRequest.current) setLanguage(next);
    } catch {
      if (request === lastRequest.current) setFailed(true);
    } finally {
      if (request === lastRequest.current) setLoading(false);
    }
  }
  function promptLine(source: string) {
    return (
      <>
        <span lang={practiceLocale}>{translate(practiceLocale, source)}</span>
        {bilingual && (
          <span className={styles.translation} lang={locale}>
            {t(source)}
          </span>
        )}
      </>
    );
  }
  function promptText(source: string) {
    return [translate(practiceLocale, source), ...(bilingual ? [t(source)] : [])].join("\n");
  }
  const rank = (item: RequirementEvidence) =>
    item.priority === "mandatory" ? 0 : item.priority === "preferred" ? 1 : 2;
  const choices = [...requirements].sort((a, b) => rank(a) - rank(b));
  const [index, setIndex] = useState(0);
  const [follow, setFollow] = useState(false);
  const [remaining, setRemaining] = useState(60);
  const [deadline, setDeadline] = useState<number | null>(null);
  useEffect(() => {
    if (deadline === null) return;
    const handle = window.setInterval(() => {
      const seconds = Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
      setRemaining(seconds);
      if (!seconds) setDeadline(null);
    }, 250);
    return () => window.clearInterval(handle);
  }, [deadline]);

  const panel = useRef<HTMLDetailsElement>(null);
  const picker = useRef<HTMLSelectElement>(null);
  useImperativeHandle(ref, () => (start) => {
    // Excerpts stay in source order, while the picker ranks mandatory items first.
    const next = choices.findIndex((item) => item.start === start);
    if (next < 0 || !panel.current) return;
    setIndex(next);
    reset(false);
    panel.current.open = true;
    picker.current?.focus({ preventScroll: true });
    panel.current.scrollIntoView({ block: "start" });
  });
  const selected = choices[index] ?? choices[0];
  if (!selected) return null;
  const challenge = catalog ? relatedChallenge(selected.text, selected.skillIds) : undefined;
  const [project] = courseWorkSamplesForRequirement(selected);
  const resource = project
    ? { path: courseWorkSamplePageHref(project), label: workSampleCopy[project].title }
    : requirementWorkshop(selected);
  const question = project ? workSampleCopy[project].question : followUpFor(selected);
  const duration = follow ? 30 : 60;
  const prompt = msg(
    "Describe a real example related to this requirement. If you are still learning, describe a practice project and name its limits.",
  );
  const stage = remaining > 45 ? 0 : remaining > 15 ? 1 : 2;
  function reset(next: boolean) {
    setDeadline(null);
    setRemaining(next ? 30 : 60);
    setFollow(next);
  }
  function download() {
    const text = [
      t("Rehearse one requirement"),
      "",
      selected.text,
      "",
      promptText(prompt),
      ...cues.map(promptText),
      "",
      t("Follow-up · 30 seconds"),
      promptText(question),
      ...(catalog && resource
        ? [
            "",
            t(resource.label),
            new URL(
              (process.env.NEXT_PUBLIC_BASE_PATH ?? "") + resource.path,
              window.location.origin,
            ).href,
          ]
        : []),
    ].join("\n");
    downloadFile("rolefoundry-rehearsal.txt", text, "text/plain;charset=utf-8");
  }
  return (
    <details
      id="packet-rehearsal"
      ref={panel}
      className={styles.rehearsal}
      onToggle={(event) => {
        if (!event.currentTarget.open) setDeadline(null);
      }}
    >
      <summary>
        <Timer size={18} aria-hidden="true" />
        {t("Rehearse one requirement")}
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <p className="muted">
        {t(
          "Try a one-minute answer and a follow-up. The timer does not record audio or grade you.",
        )}
      </p>
      <label>
        {t("Choose an excerpt to rehearse")}
        <select
          ref={picker}
          value={index}
          onChange={(event) => {
            setIndex(Number(event.target.value));
            reset(false);
          }}
        >
          {choices.map(({ start, text, priority }, i) => (
            <option value={i} key={start}>
              {i + 1} ·{" "}
              {priority ? (priority === "mandatory" ? t("Mandatory") : t("Preferred")) + " · " : ""}
              {[...text].slice(0, 72).join("")}
            </option>
          ))}
        </select>
      </label>
      <blockquote>{selected.text}</blockquote>
      <div className={styles.language} role="group" aria-label={t("Question language")}>
        <strong>{t("Question language")}</strong>
        <div className={styles.choices}>
          <button
            type="button"
            aria-pressed={language === null}
            onClick={() => void chooseLanguage(null)}
          >
            {t("Same as interface")}
          </button>
          {locales.map((option) => (
            <button
              key={option}
              lang={option}
              type="button"
              aria-pressed={language === option}
              onClick={() => void chooseLanguage(option)}
            >
              {languageNames[option]}
            </button>
          ))}
        </div>
        {practiceLocale !== locale && (
          <label className={styles.dual}>
            <input
              type="checkbox"
              checked={showTranslation}
              onChange={(event) => setShowTranslation(event.target.checked)}
            />
            {t("Show both languages in questions and notes")}
          </label>
        )}
        {loading && <p>{t("Loading questions…")}</p>}
        {failed && (
          <p role="alert">
            {t("Could not load that language. Your current questions are still available.")}
          </p>
        )}
      </div>
      <strong>{follow ? t("Follow-up · 30 seconds") : t("First answer · 60 seconds")}</strong>
      <p>{promptLine(follow ? question : prompt)}</p>
      {!follow && (
        <ol>
          {cues.map((cue, i) => (
            <li key={cue} aria-current={stage === i && remaining > 0 ? "step" : undefined}>
              {promptLine(cue)}
            </li>
          ))}
        </ol>
      )}
      <div className={styles.time}>
        <span role="timer" aria-label={t("Rehearsal time remaining")}>
          {t("{seconds} seconds remaining", { seconds: fmt.number(remaining) })}
        </span>
        <progress
          max={duration}
          value={duration - remaining}
          aria-label={t("Rehearsal progress")}
        />
      </div>
      <div className="button-row">
        <button
          type="button"
          className="button primary"
          onClick={() => {
            if (deadline !== null) {
              setDeadline(null);
              return;
            }
            const seconds = remaining || duration;
            setRemaining(seconds);
            setDeadline(performance.now() + seconds * 1000);
          }}
        >
          {deadline !== null
            ? t("Pause timer")
            : remaining > 0 && remaining < duration
              ? t("Resume timer")
              : t("Start timer")}
        </button>
        <button type="button" className="button secondary" onClick={() => reset(follow)}>
          {t("Reset timer")}
        </button>
        <button type="button" className="button secondary" onClick={() => reset(!follow)}>
          {follow ? t("Return to first answer") : t("Try the follow-up")}
        </button>
      </div>
      <p role="status">
        {remaining === 0 ? t("Time is up. What evidence could you explain more clearly?") : ""}
      </p>
      <div className={styles.links}>
        <button
          className="text-link"
          type="button"
          onClick={() => {
            const target = document.getElementById(`rehearse-excerpt-${selected.start}`);
            if (!target) return;
            setDeadline(null);
            target.focus({ preventScroll: true });
            target.scrollIntoView({ block: "center" });
          }}
        >
          {t("Back to this requirement and evidence")}
        </button>
        <button className="text-link" type="button" onClick={download} disabled={loading}>
          {t("Download this excerpt and questions (TXT)")}
        </button>
        {challenge && (
          <RelatedChallenge item={challenge} language={practiceLocale} />
        )}
        {catalog && resource && (
          <Link
            href={resource.path}
            prefetch={false}
            target="_blank"
            rel="noopener noreferrer"
            className="text-link"
          >
            {t(resource.label)}
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </Link>
        )}
      </div>
      {catalog && (
        <RehearsalCourses
          key={selected.start}
          selected={selected}
          onStudy={() => setDeadline(null)}
        />
      )}
    </details>
  );
}
