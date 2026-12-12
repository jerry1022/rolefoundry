"use client";
import { usePracticeReturnHash } from "../ui/use-practice-return-hash";
import { warmupPracticeReturnHref } from "@/modules/interview/practice-portfolio";
import { useState } from "react";
import Link from "next/link";
import { downloadFile } from "@/lib/download-file";
import { useI18n } from "@/lib/i18n";
import {
  promptCases,
  promptCourse,
  scoredPrompts,
  scorePredictions,
} from "@/modules/learning/prompt-benchmark";
import { requiredSkillJobsHref } from "@/modules/jobs/search-link";
import { PageHeading } from "../ui/page-heading";
import { PracticeRoleRequirement } from "./practice-role-requirement";
import styles from "./prompt-benchmark.module.css";

const courseUrl = "https://www.deeplearning.ai" + promptCourse.path;
export function PromptBenchmark() {
  const returnToPractice = warmupPracticeReturnHref(usePracticeReturnHash());
  const { t } = useI18n();
  const [picked, setPicked] = useState("");
  const [custom, setCustom] = useState("");
  const [notes, setNotes] = useState<Record<string, { reason: string; next: string }>>({});
  const draft = notes[picked] ?? { reason: "", next: "" };
  function editNote(key: "reason" | "next", value: string) {
    setNotes((prev) => ({ ...prev, [picked]: { ...draft, [key]: value } }));
  }
  const reason = t("Why choose {id}? Which error would you fix first?", { id: picked });
  const next = t(
    "How would you test your revision on unseen tickets before using it with customers?",
  );
  const [errorsOnly, setErrorsOnly] = useState(false);
  const own = scorePredictions(custom);
  const selected = scoredPrompts.find((row) => row.id === picked);
  const title = t("Compare three prompts on ten tickets");
  const intro = t("The English test cases and predictions are fictional. No AI service runs here.");
  const rule = t("First avoid missing any blocked users. Then maximize correct labels.");
  const key = t("B = cannot continue · O = open request or workaround · F = confirmed fixed");
  const feedback = selected?.missed.length
    ? t(
        "Case 5 is still blocked despite the service notice. Compare the user’s latest report with the status page.",
      )
    : t(
        "C catches every blocker. It also escalates cases 4 and 10 despite working alternatives. Test a clearer workaround rule on new tickets.",
      );
  const scores = own ? [...scoredPrompts, { id: t("My results"), ...own }] : scoredPrompts;
  function metrics(score: NonNullable<ReturnType<typeof scorePredictions>>) {
    return t("{correct} of 10 correct · {missed} blockers missed", {
      correct: score.correct,
      missed: score.missed.length,
    });
  }
  function exportCases() {
    const data = promptCases.map(([ticket], i) => ({ id: i + 1, ticket }));
    downloadFile(
      "rolefoundry-tickets.json",
      JSON.stringify(data, null, 2),
      "application/json;charset=utf-8",
    );
  }
  function exportNotes() {
    if (!selected) return;
    const lines = [
      title,
      intro,
      courseUrl,
      key,
      rule,
      "",
      ...scoredPrompts.map(({ id, prompt }) => id + " · " + prompt),
      ...scores.map((score) => score.id + " · " + metrics(score)),
      "",
      t("My choice") + " · " + selected.id,
      feedback,
      "",
      reason,
      draft.reason.trim(),
      "",
      next,
      draft.next.trim(),
      "",
      ...promptCases.flatMap(([ticket, label], index) => [
        index + 1 + ". " + ticket,
        [
          t("Expected label") + " · " + label,
          ...scores.map((score) => score.id + " · " + score.labels[index]),
        ].join(" | "),
        "",
      ]),
    ];
    downloadFile("rolefoundry-prompt-review.txt", lines.join("\n"), "text/plain;charset=utf-8");
  }
  return (
    <div className="learning-workspace">
      <PageHeading
        eyebrow={t("Learning path")}
        title={title}
        description={intro}
        action={
          <Link
            className="button secondary"
            href={returnToPractice ?? "/courses/"}
            prefetch={false}
          >
            {returnToPractice ? t("Back to interview practice task") : t("Course resources")}
          </Link>
        }
      />
      <PracticeRoleRequirement topic="prompt-benchmark" />
      <section className={"panel " + styles.sheet} aria-label={t("Prompt comparison worksheet")}>
        <p>
          DeepLearning.AI ·{" "}
          <a
            className="text-link"
            lang="en"
            href={courseUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            {promptCourse.title}
          </a>
        </p>
        <h2>{t("Which prompt would you test next?")}</h2>
        <p>{rule}</p>
        <p className={styles.key}>{key}</p>
        <div className={styles.variants}>
          {scoredPrompts.map((row) => (
            <button
              type="button"
              key={row.id}
              aria-pressed={picked === row.id}
              onClick={() => setPicked(row.id)}
            >
              <strong>{t("Prompt {id}", { id: row.id })}</strong>
              <span lang="en">{row.prompt}</span>
              <b>{metrics(row)}</b>
            </button>
          ))}
        </div>
        <div role="status">{selected && <p className={styles.result}>{feedback}</p>}</div>
        <details className={styles.experiment}>
          <summary>{t("Try my own ten predictions")}</summary>
          <p>
            {t(
              "Download the tickets without answers. Run your prompt separately and enter one letter per ticket in order. Only labels are needed.",
            )}
          </p>
          <button type="button" className="button secondary" onClick={exportCases}>
            {t("Download ten unlabeled tickets (JSON)")}
          </button>
          <label>
            {t("My ten labels (B, O or F)")}
            <input
              className="text-input"
              value={custom}
              autoComplete="off"
              spellCheck={false}
              maxLength={80}
              onChange={(event) => setCustom(event.target.value)}
            />
          </label>
          <p aria-live="polite">
            {own
              ? metrics(own)
              : custom && t("Enter exactly ten letters, optionally separated by spaces or commas.")}
          </p>
        </details>
        <div className={styles.review}>
          <h2>{t("Inspect the predictions")}</h2>
          <label>
            <input
              type="checkbox"
              checked={errorsOnly}
              onChange={(event) => setErrorsOnly(event.target.checked)}
            />
            {t("Only show cases with errors")}
          </label>
        </div>
        <ol className={styles.cases}>
          {promptCases.map(([ticket, expected], index) => {
            if (errorsOnly && scores.every((score) => score.labels[index] === expected))
              return null;
            return (
              <li key={index} value={index + 1}>
                <p lang="en">{ticket}</p>
                <div className={styles.labels}>
                  <strong>
                    {t("Expected label")} · {expected}
                  </strong>
                  {scores.map((score) => (
                    <span key={score.id} data-wrong={score.labels[index] !== expected}>
                      {score.id} · {score.labels[index]}{" "}
                      {score.labels[index] !== expected && t("Mismatch")}
                    </span>
                  ))}
                </div>
              </li>
            );
          })}
        </ol>
        {selected && (
          <>
            <h2>{t("Explain your decision")}</h2>
            <p className="muted">
              {t(
                "Optional notes stay on this page. Download includes only your notes for the selected prompt.",
              )}
            </p>
            <label className={styles.note}>
              {reason}
              <textarea
                rows={3}
                maxLength={1200}
                className="text-input"
                value={draft.reason}
                onChange={(event) => editNote("reason", event.target.value)}
              />
            </label>
            <label className={styles.note}>
              {next}
              <textarea
                rows={3}
                maxLength={1200}
                className="text-input"
                value={draft.next}
                onChange={(event) => editNote("next", event.target.value)}
              />
            </label>
            <button type="button" className="button primary" onClick={exportNotes}>
              {t("Download prompt review (TXT)")}
            </button>
          </>
        )}
        <p>
          <Link className="text-link" prefetch={false} href={requiredSkillJobsHref("prompting")}>
            {t("Find roles requiring prompt engineering")}
          </Link>
        </p>
      </section>
    </div>
  );
}
