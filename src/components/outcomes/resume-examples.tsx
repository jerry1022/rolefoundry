"use client";
import { useEffect, useMemo, useState, type RefObject } from "react";
import { useI18n } from "@/lib/i18n";
import { downloadFile } from "@/lib/download-file";
import type { SkillDictionary } from "@/modules/skills/model";
import type { PublishedJob } from "@/modules/jobs/model";
import { publicRoleRequirementHref } from "@/modules/jobs/requirement-focus";
import {
  compareResumeExamples,
  type ExampleRequirement,
  maxExampleCharacters,
  maxExampleLines,
  resumeExampleLines,
} from "@/modules/outcomes/resume-examples";
import styles from "./resume-examples.module.css";

export function ResumeExamples({
  dictionary,
  requirements,
  requiredOnly,
  job,
  dirty,
}: {
  dictionary: SkillDictionary;
  requirements: ExampleRequirement[];
  job?: Pick<PublishedJob, "id" | "versionId">;
  requiredOnly: boolean;
  dirty: RefObject<boolean>;
}) {
  const { locale, t } = useI18n();
  const [text, setText] = useState("");
  const [checked, setChecked] = useState(false);
  const [pairs, setPairs] = useState<Record<number, number>>({});
  const rows = useMemo(
    () => (checked ? compareResumeExamples(text, requirements, dictionary) : []),
    [text, checked, requirements, dictionary],
  );
  const visible = rows.filter((row) => !requiredOnly || row.requirement.priority === "mandatory");
  const selected = visible.flatMap(({ requirement, options, position }) => {
    const example = options.find((x) => x.index === pairs[position]);
    return example ? [{ requirement, example, position }] : [];
  });
  useEffect(() => {
    dirty.current = Boolean(text.trim());
    return () => {
      dirty.current = false;
    };
  }, [dirty, text]);
  const names = new Map(
    dictionary.skills.map((skill) => [
      skill.id,
      locale === "zh-TW" ? skill.nameZhTw : skill.nameEn,
    ]),
  );
  const title = t("Compare resume examples privately");
  const tooLong =
    text.length > maxExampleCharacters || resumeExampleLines(text).length > maxExampleLines;
  function edit(value: string) {
    setText(value);
    setPairs({});
    setChecked(false);
  }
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
    <details className={styles.box}>
      <summary>{title}</summary>
      <p>
        {t(
          "Paste short examples without contact details. They stay on this page and are excluded from your resume, letter and preparation packet.",
        )}
      </p>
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
          {t("Compare examples")}
        </button>
        {text && (
          <button type="button" className="text-link" onClick={() => edit("")}>
            {t("Clear examples and pairings")}
          </button>
        )}
      </div>
      {checked && (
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
          <ol>
            {visible.map(({ requirement: r, options, position }, i) => {
              const chosen = options.find((x) => x.index === pairs[position]);
              const suggestion = options[0].overlap.length ? options[0] : null;
              const shown = chosen ?? suggestion;
              return (
                <li key={position}>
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
                </li>
              );
            })}
          </ol>
        </>
      )}
    </details>
  );
}
