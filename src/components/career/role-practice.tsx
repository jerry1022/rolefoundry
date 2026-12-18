"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  ArrowRight,
  CheckCircle2,
  RotateCcw,
  BookOpen,
  Copy,
  Download,
  FlaskConical,
  MessageSquareText,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { downloadFile } from "@/lib/download-file";
import { msg, useI18n, useLocaleChange, type Locale } from "@/lib/i18n";
import { externalTrackerDraftHref } from "@/modules/applications/external-entry";
import { labLibraryHref } from "@/modules/learning/lab-quiz";
import { firstCourse } from "@/modules/learning/role-finder";
import {
  practiceCourseHref,
  practiceFromHash,
  practicePaths,
  practiceSources,
  rolePracticeHref,
  type PracticeCase,
} from "@/modules/learning/role-practice";
import { courseTasks, decisions } from "./practice-decisions";
import { DecisionInvite } from "./decision-invite";
import { DecisionReport, type PickedCase } from "./decision-report";
import { useOpeningChecks } from "@/components/jobs/use-opening-checks";
import type { PracticeMatch } from "@/modules/learning/practice-requirements";
import { PracticeRequirements, PracticeOpenings, usePracticeSearch } from "./practice-requirements";
import type { CatalogSample } from "@/modules/jobs/catalog-sample";
import {
  mergeProgress,
  type PracticeNotes as Notes,
  type PracticeDrafts,
} from "@/modules/learning/practice-progress";
import { PracticeReturn } from "./practice-return";
import { publicRoleRequirementHref } from "@/modules/jobs/requirement-focus";
import { prompts } from "./practice-prompts";
import styles from "./role-practice.module.css";

const tracks = {
  "data-engineering": msg("Data engineering interviews"),
  "ai-automation-operations": msg("AI operations interviews"),
  "ai-design-content": msg("AI design interviews"),
};
const criteria = [
  msg("I explained my first step and why it matters."),
  msg("I named a way to verify the result."),
  msg("I addressed the change in the follow-up."),
];
const tips = [
  msg("Add one decision and the reason behind it."),
  msg("Add a metric or observation that would change your mind."),
  msg("Explain what changes under the new constraint."),
];
type Translate = (s: string) => string;
const blank: Notes = { answer: "", follow: "", revealed: false, checked: [false, false, false] };

export function RolePractice({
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
  const [ready, setReady] = useState(false);
  const [item, select] = useState<PracticeCase>(practiceSources[0]);
  const revealFocus = useRef(false);
  const reviseFocus = useRef(false);
  const question = useRef<HTMLHeadingElement>(null);
  const checks = useOpeningChecks();
  const [cache, remember] = useState<CatalogSample>();
  const search = usePracticeSearch(cache, remember);
  const [drafts, save] = useState<PracticeDrafts>({});
  useEffect(() => {
    setLocale(initial, { remember: false });
    const read = () => select(practiceFromHash(window.location.hash));
    read();
    setReady(true);
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [initial, setLocale]);
  const starting = !ready || loading === initial;
  const locale = starting ? initial : current;
  const t: Translate = (s) => (starting ? (messages?.[s] ?? s) : translate(s));
  const key = locale + "/" + item.id;
  const notes = drafts[key] ?? blank;
  function edit(patch: Partial<Notes>) {
    save((previous) => ({ ...previous, [key]: { ...(previous[key] ?? blank), ...patch } }));
  }
  function choose(next: PracticeCase) {
    window.history.replaceState(
      window.history.state,
      "",
      window.location.pathname + "#case=" + next.id,
    );
    select(next);
  }
  const share = origin + rolePracticeHref(locale, item);
  const prompt = prompts[item.id];
  const decision = decisions[item.id];
  const supported = notes.choice === decision.supported;
  const verdict = supported ? t("Supported by the data") : t("Take another look");
  function jump(row: PracticeCase) {
    choose(row);
    window.requestAnimationFrame(() => {
      question.current?.focus({ preventScroll: true });
      question.current?.scrollIntoView({ block: "start" });
    });
  }
  function tryTopic(next: PracticeCase, pinned?: PracticeMatch) {
    if (pinned) {
      const target = locale + "/" + next.id;
      save((previous) => {
        const draft = previous[target] ?? blank;
        if (draft.pinned || draft.reference || draft.first !== undefined) return previous;
        return { ...previous, [target]: { ...draft, pinned } };
      });
    }
    jump(next);
  }
  const picks = practiceSources.flatMap<PickedCase>((row) => {
    const draft = drafts[locale + "/" + row.id];
    return draft?.first === undefined
      ? []
      : [{ item: row, first: draft.first, reviewChoice: draft.reviewChoice }];
  });
  const position = practiceSources.findIndex((row) => row.id === item.id);
  const nextCase = [
    ...practiceSources.slice(position + 1),
    ...practiceSources.slice(0, position),
  ].find((row) => !picks.some((p) => p.item.id === row.id));
  const missing = notes.checked.indexOf(false);
  const tip =
    missing === -1
      ? t("Try the same decision with the sample data, then compare your results.")
      : t(tips[missing]);
  const course = firstCourse[item.path].title;
  function download() {
    const rows = [
      t("Interview practice notes"),
      item.company + " · " + item.title,
      share,
      "",
      t(prompt.question),
    ];
    if (notes.pinned) {
      const { job, index } = notes.pinned;
      const row = job.requirements[index];
      rows.push(
        "",
        t("Requirement for this answer"),
        job.company + " · " + job.title,
        row.priority === "mandatory" ? t("Mandatory") : t("Preferred"),
        row.text,
        origin + publicRoleRequirementHref(job, index),
        "",
      );
    }
    if (notes.reference)
      rows.push(
        "",
        t("Previously pinned requirement"),
        origin + publicRoleRequirementHref(notes.reference, notes.reference.index),
        "",
      );
    if (notes.choice !== undefined) {
      rows.push(
        "",
        t("Try a decision with sample data"),
        t(decision.scenario),
        t("Your choice"),
        t(decision.options[notes.choice]),
        verdict,
        t(decision.reasoning),
        "",
      );
    }
    rows.push(t("My first answer"), notes.answer);
    if (notes.revealed)
      rows.push(
        "",
        t(prompt.follow),
        t("My follow-up answer"),
        notes.follow,
        "",
        t("Check your answer against this example"),
        t(prompt.example),
        "",
        t("Answer review checklist"),
        ...criteria.map((label, i) => (notes.checked[i] ? "[x] " : "[ ] ") + t(label)),
        t("Your next revision"),
        tip,
      );
    if (notes.revision?.trim()) rows.push("", t("My revised answer"), notes.revision);
    rows.push(
      "",
      t("Open the sample project"),
      origin + labLibraryHref(locale, item.path),
      course,
      t(courseTasks[item.path]),
      practiceCourseHref(item.path),
      "",
      t("Read the employer’s page"),
      item.url,
      t(
        "Links checked on 13 December 2026. Check the employer’s page for current availability and eligibility.",
      ),
    );
    downloadFile(
      "rolefoundry-" + item.id + "-" + locale + ".txt",
      rows.join("\n"),
      "text/plain;charset=utf-8",
    );
  }
  return (
    <article lang={locale} className={styles.shell} aria-labelledby="practice-title">
      <header>
        <div className={styles.label}>
          <MessageSquareText aria-hidden="true" size={17} />
          {t("AI interviews")}
        </div>
        <h1 id="practice-title">{t("9 interview questions for AI careers")}</h1>
        <p>
          {t(
            "Practice data engineering, AI operations and design interviews. Answer one question, then open your report to find related jobs and DeepLearning.AI courses.",
          )}
        </p>
        <PracticeReturn
          key={locale}
          label={t("Save, resume or schedule practice")}
          origin={origin}
          locale={locale}
          item={item}
          drafts={drafts}
          onImport={(file, target) => {
            save((previous) => mergeProgress(file, previous, locale));
            jump(target);
          }}
        />
      </header>
      <div className={styles.tracks} role="group" aria-label={t("Choose a practice track")}>
        {practicePaths.map((path) => (
          <button
            key={path}
            type="button"
            aria-pressed={path === item.path}
            onClick={() => {
              if (path !== item.path) choose(practiceSources.find((row) => row.path === path)!);
            }}
          >
            {t(tracks[path])}
          </button>
        ))}
      </div>
      <div className={styles.cases} role="group" aria-label={t("Choose an interview scenario")}>
        {practiceSources
          .filter((row) => row.path === item.path)
          .map((row, i) => (
            <button
              type="button"
              key={row.id}
              aria-pressed={row.id === item.id}
              onClick={() => choose(row)}
            >
              <strong>
                0{i + 1}　{t(prompts[row.id].label)}
              </strong>
              <span lang="en">
                {row.company} · {row.location}
              </span>
            </button>
          ))}
      </div>
      <div className={styles.layout}>
        <section className={styles.paper} key={key}>
          <h2 aria-live="polite" tabIndex={-1} ref={question}>
            {t(prompt.question)}
          </h2>
          <div className={styles.drill}>
            <div className={styles.kicker}>
              <strong>{t("Try a decision with sample data")}</strong>
              <span>
                {t("Tried")} {picks.length} / {practiceSources.length}
              </span>
            </div>
            <p id="practice-scenario">{t(decision.scenario)}</p>
            <div className={styles.options} role="group" aria-labelledby="practice-scenario">
              {decision.options.map((option, index) => (
                <button
                  type="button"
                  key={option}
                  aria-pressed={notes.choice === index}
                  onClick={() => {
                    const choice = index === 0 ? 0 : 1;
                    edit({ choice, first: notes.first ?? choice });
                  }}
                >
                  <span aria-hidden="true">{index + 1}</span>
                  {t(option)}
                </button>
              ))}
            </div>
            <div role="status" className={styles.feedback}>
              {notes.choice !== undefined && (
                <>
                  <strong>
                    {supported ? (
                      <CheckCircle2 size={16} aria-hidden="true" />
                    ) : (
                      <RotateCcw size={16} aria-hidden="true" />
                    )}
                    {verdict}
                  </strong>
                  <p>{t(decision.reasoning)}</p>
                </>
              )}
            </div>
            {notes.choice !== undefined && nextCase && (
              <button type="button" className="text-link" onClick={() => jump(nextCase)}>
                {t("Try another scenario")} <ArrowRight aria-hidden="true" size={16} />
              </button>
            )}
            {notes.choice !== undefined && (
              <DecisionInvite item={item} locale={locale} origin={origin} t={t} />
            )}
            {picks.length > 0 && (
              <DecisionReport
                picks={picks}
                openings={
                  <PracticeOpenings
                    topics={picks.map(({ item }) => item.id)}
                    tryTopic={tryTopic}
                    hasPin={(id) => {
                      const draft = drafts[locale + "/" + id];
                      return !!(draft?.pinned || draft?.reference);
                    }}
                    checks={checks}
                    cache={cache}
                    search={search}
                  />
                }
                onReview={(row, reviewChoice) => {
                  const target = locale + "/" + row.id;
                  save((previous) => {
                    const draft = previous[target];
                    return draft?.first === undefined
                      ? previous
                      : { ...previous, [target]: { ...draft, reviewChoice } };
                  });
                }}
                jump={jump}
                t={t}
                locale={locale}
                origin={origin}
                loading={!!loading}
              />
            )}
          </div>
          {notes.reference && (
            <div className={styles.tip}>
              <Link
                className="text-link"
                href={publicRoleRequirementHref(notes.reference, notes.reference.index)}
                prefetch={false}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("Previously pinned requirement")}
                <span className="sr-only"> · {t("Opens separately")}</span>
              </Link>
              <p>
                {t("Open the saved link to check whether the same posting is still available.")}
              </p>
              <button
                className="text-link"
                type="button"
                onClick={() => edit({ reference: undefined })}
              >
                {t("Remove from my answer notes")}
              </button>
            </div>
          )}
          <PracticeRequirements
            checks={checks}
            item={item}
            pinned={notes.pinned}
            pin={(pinned) => edit({ pinned, reference: undefined })}
            cache={cache}
            search={search}
            triggerLabel={t("Find job requirements for this exercise")}
          />
          <p>
            {t(
              "These notes stay on this page. Changing the question or language keeps a separate draft. Download before leaving.",
            )}
          </p>
          <label>
            {t("Explain your first step")}
            <textarea
              value={notes.answer}
              rows={4}
              maxLength={4000}
              autoComplete="off"
              placeholder={t("What would you do first, and why?")}
              onChange={(event) => edit({ answer: event.target.value, checked: blank.checked })}
            />
          </label>
          {!notes.revealed ? (
            <button
              type="button"
              className="button primary"
              onClick={() => {
                revealFocus.current = true;
                edit({ revealed: true });
              }}
            >
              {t("Reveal a follow-up question")}
            </button>
          ) : (
            <>
              <label>
                {t(prompt.follow)}
                <textarea
                  ref={(node) => {
                    if (node && revealFocus.current) {
                      revealFocus.current = false;
                      node.focus();
                    }
                  }}
                  value={notes.follow}
                  rows={3}
                  maxLength={4000}
                  autoComplete="off"
                  placeholder={t("How would you respond?")}
                  onChange={(event) => edit({ follow: event.target.value, checked: blank.checked })}
                />
              </label>
              <details className={styles.example}>
                <summary>{t("Check your answer against this example")}</summary>
                <p>{t(prompt.example)}</p>
              </details>
              <fieldset>
                <legend>{t("Answer review checklist")}</legend>
                {criteria.map((label, i) => (
                  <label key={label}>
                    <input
                      type="checkbox"
                      checked={notes.checked[i]}
                      disabled={!(i === 2 ? notes.follow : notes.answer).trim()}
                      onChange={() =>
                        edit({
                          checked: notes.checked.map((value, j) => (i === j ? !value : value)),
                        })
                      }
                    />
                    {t(label)}
                  </label>
                ))}
              </fieldset>
              <div className={styles.tip} role="status">
                <strong>{t("Your next revision")}</strong>
                {tip}
              </div>
              {notes.revision !== undefined ? (
                <div className={styles.rewrite}>
                  <h3>{t("Compare both takes")}</h3>
                  <div>
                    <strong>{t("Your earlier answers")}</strong>
                    <p tabIndex={0}>{[notes.answer, notes.follow].filter(Boolean).join("\n\n")}</p>
                  </div>
                  <p id="revision-guide">
                    {t(
                      "Make one clear recommendation. Cite a figure or rule from the case and say what you would check next.",
                    )}
                  </p>
                  <label>
                    {t("My revised answer")}
                    <textarea
                      ref={(node) => {
                        if (node && reviseFocus.current) {
                          reviseFocus.current = false;
                          node.focus();
                        }
                      }}
                      aria-describedby="revision-guide"
                      rows={5}
                      maxLength={4000}
                      autoComplete="off"
                      placeholder={t(
                        "Draft the next version here. Your earlier answers stay above.",
                      )}
                      value={notes.revision}
                      onChange={(e) => edit({ revision: e.target.value })}
                    />
                  </label>
                </div>
              ) : notes.answer.trim() && notes.follow.trim() ? (
                <button
                  type="button"
                  className="text-link"
                  onClick={() => {
                    reviseFocus.current = true;
                    edit({ revision: "" });
                  }}
                >
                  {t("Rewrite with the evidence")} <ArrowRight aria-hidden="true" size={16} />
                </button>
              ) : null}
            </>
          )}
          <div className={styles.actions}>
            <button
              type="button"
              className="button secondary"
              disabled={
                !!loading ||
                (!notes.answer.trim() &&
                  !notes.follow.trim() &&
                  !notes.revision?.trim() &&
                  notes.choice === undefined &&
                  !notes.pinned &&
                  !notes.reference)
              }
              onClick={download}
            >
              <Download size={16} aria-hidden="true" />
              {t("Download this answer and review")}
            </button>
            <CopyQuestion t={t} url={share} />
          </div>
        </section>
        <div className={styles.side}>
          <section className={styles.learn}>
            <h2>{t("Use a lesson in your next answer")}</h2>
            <p>{t(courseTasks[item.path])}</p>
            <a href={practiceCourseHref(item.path)} target="_blank" rel="noopener noreferrer">
              <BookOpen size={18} aria-hidden="true" />
              <span lang="en">
                DeepLearning.AI
                <br />
                {course}
              </span>
              <span className="sr-only">{t("Opens separately")}</span>
            </a>
            <Link
              prefetch={false}
              href={labLibraryHref(locale, item.path)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <FlaskConical size={18} aria-hidden="true" />
              {t("Open the sample project")}
              <span className="sr-only">{t("Opens separately")}</span>
            </Link>
            <Link
              prefetch={false}
              href={"/jobs/?specialization=" + item.path}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("Search this career path")}
              <span className="sr-only">{t("Opens separately")}</span>
            </Link>
          </section>
          <section className={styles.source}>
            <h2>{t("Check the external source")}</h2>
            <p>
              {t(
                "These questions were written by RoleFoundry and are independent of the employers.",
              )}
            </p>
            <strong lang="en">{item.title}</strong>
            <span lang="en">
              {item.company} · {item.location}
            </span>
            <p>
              {t(
                "Links checked on 13 December 2026. Check the employer’s page for current availability and eligibility.",
              )}
            </p>
            <a href={item.url} target="_blank" rel="noopener noreferrer">
              {t("Read the employer’s page")}
              <ArrowUpRight aria-hidden="true" size={16} />
              <span className="sr-only">{t("Opens separately")}</span>
            </a>
            {process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" && (
              <>
                <Link
                  prefetch={false}
                  href={externalTrackerDraftHref({
                    company: item.company,
                    title: item.title,
                    externalUrl: item.url,
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t("Review a tracking draft")}
                  <span className="sr-only">{t("Opens separately")}</span>
                </Link>
                <p>
                  {t(
                    "Only the company, job title and source link go into the draft. Review it before saving.",
                  )}
                </p>
              </>
            )}
          </section>
        </div>
      </div>
    </article>
  );
}

function CopyQuestion({ url, t }: { url: string; t: Translate }) {
  const [copied, setCopied] = useState<boolean | null>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return (
    <>
      <button type="button" className="text-link" onClick={() => void copy()}>
        <Copy size={16} aria-hidden="true" />
        {t("Copy question link only")}
      </button>
      <div role="status">
        {copied === true && t("Question link copied without your answers.")}
        {copied === false && (
          <label>
            {t("Select and copy this question link")}
            <input readOnly onFocus={(e) => e.currentTarget.select()} value={url} />
          </label>
        )}
      </div>
    </>
  );
}
