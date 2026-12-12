"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { useI18n } from "@/lib/i18n";
import { downloadFile } from "@/lib/download-file";
import type { SkillDictionary } from "@/modules/skills/model";
import type { PublishedJob } from "@/modules/jobs/model";
import { GuardedLink } from "../ui/navigation-guard";
import { roleRequirementExercise } from "@/lib/requirement-workshops";
import {
  publicRoleRequirementHref,
  requirementPracticeHref,
} from "@/modules/jobs/requirement-focus";
import {
  compareResumeExamples,
  type ExampleRequirement,
  maxExampleCharacters,
  maxExampleLines,
  resumeExampleLines,
} from "@/modules/outcomes/resume-examples";
import { RemainingPractice } from "./remaining-practice";
import styles from "./resume-examples.module.css";

type Review = {
  dictionary: SkillDictionary;
  requirements: ExampleRequirement[];
  job?: PublishedJob;
  requiredOnly: boolean;
};

export function ResumeExamples({ dirty, ...review }: Review & { dirty: RefObject<boolean> }) {
  const { t } = useI18n();
  return (
    <details className={styles.box}>
      <summary>{t("Compare resume examples privately")}</summary>
      <p>
        {t(
          "Paste short examples without contact details. They stay on this page and are excluded from your resume, letter and preparation packet.",
        )}
      </p>
      <ExampleEntry dirty={dirty} action={t("Compare examples")}>
        {(text) => <ResumePairings text={text} {...review} />}
      </ExampleEntry>
    </details>
  );
}

export function ExampleEntry({
  dirty,
  action,
  children,
}: {
  dirty: RefObject<boolean>;
  action: string;
  children: (text: string) => ReactNode;
}) {
  const { t } = useI18n();
  const [text, setText] = useState("");
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    dirty.current = Boolean(text.trim());
    return () => {
      dirty.current = false;
    };
  }, [dirty, text]);
  const tooLong =
    text.length > maxExampleCharacters || resumeExampleLines(text).length > maxExampleLines;
  function edit(value: string) {
    setText(value);
    setChecked(false);
  }
  return (
    <>
      <label>
        {t("One example per line")}
        <textarea
          rows={4}
          className="text-input"
          value={text}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => edit(event.target.value)}
        />
      </label>
      <p className="muted">
        {t(
          "Up to {lines} lines and {chars} characters. Editing the examples resets the pairings.",
          { lines: maxExampleLines, chars: maxExampleCharacters },
        )}
      </p>
      {tooLong && (
        <p role="alert">{t("Shorten your examples to compare them. Nothing was truncated.")}</p>
      )}
      <div className="button-row">
        <button
          type="button"
          className="button secondary"
          disabled={tooLong || !text.trim() || checked}
          onClick={() => setChecked(true)}
        >
          {action}
        </button>
        {text && (
          <button type="button" className="text-link" onClick={() => edit("")}>
            {t("Clear examples and pairings")}
          </button>
        )}
      </div>
      {checked && children(text)}
    </>
  );
}

export function ResumePairings({
  dictionary,
  requirements,
  requiredOnly,
  job,
  text,
}: Review & { text: string }) {
  const { locale, t } = useI18n();
  const list = useRef<HTMLOListElement>(null);
  const [pairs, setPairs] = useState<Record<number, number>>({});
  const rows = useMemo(
    () => compareResumeExamples(text, requirements, dictionary),
    [text, requirements, dictionary],
  );
  const visible = rows.filter((row) => !requiredOnly || row.requirement.priority === "mandatory");
  const selected = visible.flatMap(({ requirement, options, position }) => {
    const example = options.find((x) => x.index === pairs[position]);
    return example ? [{ requirement, example, position }] : [];
  });
  const paired = new Set(selected.map(({ position }) => position));
  const remaining = visible.filter(({ position }) => !paired.has(position));
  const names = new Map(
    dictionary.skills.map((skill) => [
      skill.id,
      locale === "zh-TW" ? skill.nameZhTw : skill.nameEn,
    ]),
  );
  const title = t("Compare resume examples privately");
  const hint = t("Explain what you did, the result you observed and what you cannot claim.");
  function download() {
    if (!selected.length) return;
    const lines = [
      title,
      hint,
      "",
      ...selected.flatMap(({ requirement, example, position }, i) => [
        i + 1 + ". " + requirement.text,
        ...(job
          ? [
              new URL(
                (process.env.NEXT_PUBLIC_BASE_PATH || "") +
                  publicRoleRequirementHref(job, position),
                window.location.origin,
              ).href,
            ]
          : []),
        t("My example") + " · " + example.text,
        "",
      ]),
    ];
    downloadFile("rolefoundry-resume-examples.txt", lines.join("\n"), "text/plain;charset=utf-8");
  }
  return (
    <>
      <p>
        {t(
          "Examples with shared skill terms appear first. Choose a line yourself, even if the wording differs.",
        )}
      </p>
      <p>{hint}</p>
      <p role="status">
        {t("Selected examples for {count} of {total} visible requirements", {
          count: selected.length,
          total: visible.length,
        })}
      </p>
      <button
        type="button"
        className="button secondary"
        disabled={!selected.length}
        onClick={download}
      >
        {t("Download selected pairs (TXT)")}
      </button>
      {job && (
        <RemainingPractice
          job={job}
          positions={remaining.map(({ position }) => position)}
          focus={(position) => {
            const row = list.current?.querySelector<HTMLLIElement>(`[data-requirement="${position}"]`);
            row?.focus({ preventScroll: true });
            row?.scrollIntoView({ block: "start" });
          }}
        />
      )}
      <ol ref={list}>
        {visible.map(({ requirement: r, options, position }, i) => {
          const chosen = options.find((x) => x.index === pairs[position]);
          const suggestion = options[0].overlap.length ? options[0] : null;
          const shown = chosen ?? suggestion;
          const exercise = job && roleRequirementExercise(job, position);
          return (
            <li key={position} data-requirement={position} tabIndex={job ? -1 : undefined}>
              {r.priority && (
                <strong>{r.priority === "mandatory" ? t("Mandatory") : t("Preferred")}</strong>
              )}
              <p>{r.text}</p>
              {shown ? (
                <>
                  <strong>{chosen ? t("My example") : t("Suggested example")}</strong>
                  <blockquote>{shown.text}</blockquote>
                </>
              ) : null}
              <p className="muted">
                {shown?.overlap.length
                  ? t("Shared skill terms · {skills}", {
                      skills: shown.overlap.map((id) => names.get(id) || id).join(" · "),
                    })
                  : t("No shared skill terms. Review the wording yourself.")}
              </p>
              <label>
                {t("Choose an example for requirement {number}", { number: i + 1 })}
                <select
                  className="text-input"
                  value={chosen?.index ?? -1}
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    setPairs((prev) => ({ ...prev, [position]: value }));
                  }}
                >
                  <option value={-1}>{t("Leave unpaired")}</option>
                  {options.map((ex) => (
                    <option key={ex.index} value={ex.index}>
                      {ex.index + 1} · {ex.text}
                    </option>
                  ))}
                </select>
              </label>
              {job && (
                <GuardedLink
                  className={`text-link ${styles.practice}`}
                  href={exercise?.href ?? requirementPracticeHref(job, position)}
                  target="_blank"
                  rel="noopener noreferrer"
                  prefetch={false}
                >
                  {exercise ? t(exercise.label) : t("Practice this requirement")}
                  <span className="sr-only">{t("Opens in a new tab")}</span>
                </GuardedLink>
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}
