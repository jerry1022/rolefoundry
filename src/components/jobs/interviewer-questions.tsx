"use client";

import { useId, useState } from "react";
import { downloadFile } from "@/lib/download-file";
import { msg, useI18n } from "@/lib/i18n";
import { localizedJobText, type PublishedJob } from "@/modules/jobs/model";

const labels = [
  msg("Success in the role"),
  msg("The team’s current approach"),
  msg("How work is evaluated"),
] as const;
const questionLimit = 400;

export function InterviewerQuestions({
  job,
  linkedRequirement,
}: {
  job: PublishedJob;
  linkedRequirement?: number;
}) {
  const { t, locale } = useI18n();
  const control = useId();
  const [selected, setSelected] = useState<number>();
  const [edits, setEdits] = useState<Record<number, Record<number, string>>>({});
  const [copyStatus, setCopyStatus] = useState<{
    text: string;
    result: "copied" | "unavailable";
  }>();
  const index = selected ?? linkedRequirement;
  const mandatory = job.requirements.findIndex(({ priority }) => priority === "mandatory");
  const active = index ?? Math.max(0, mandatory);
  const requirement = job.requirements[active];
  if (!requirement) return null;

  const prompts = [
    requirement.priority === "mandatory"
      ? t(
          "What would a strong first 90 days look like for someone taking on this part of the role?",
        )
      : t(
          "How often does this preferred skill come up, and what would be a useful first project for it?",
        ),
    t("What is a recent example of this work, and how did the team approach it?"),
    t("What evidence would you look for to decide that this work was ready to ship or hand off?"),
  ];
  const questions = prompts.map((prompt, position) => edits[active]?.[position] ?? prompt);
  const nonempty = questions.map((question) => question.trim()).filter(Boolean);
  const title = t("Questions to ask the interviewer");
  const output = [
    title,
    `${localizedJobText(job, locale).title} · ${job.company}`,
    `${t("Requirement from the job posting")} — ${requirement.text}`,
    "",
    ...nonempty.map((question, position) => `${position + 1}. ${question}`),
    "",
  ].join("\n");

  async function copy() {
    try {
      await navigator.clipboard.writeText(output);
      setCopyStatus({ text: output, result: "copied" });
    } catch {
      setCopyStatus({ text: output, result: "unavailable" });
    }
  }

  return (
    <details className="panel interviewer-questions">
      <summary>{title}</summary>
      <div className="interviewer-questions-fields">
        <p className="muted">
          {t(
            "Pick a requirement to prepare questions about the work, the team and how success is measured.",
          )}
        </p>
        <label htmlFor={`${control}-requirement`}>{t("Requirement to discuss")}</label>
        <select
          id={`${control}-requirement`}
          className="text-input"
          value={active}
          onChange={(event) => {
            setSelected(Number(event.target.value));
            setCopyStatus(undefined);
          }}
        >
          {job.requirements.map(({ text, priority }, position) => (
            <option key={position} value={position}>
              {t(priority === "mandatory" ? msg("Mandatory") : msg("Preferred"))} · {text}
            </option>
          ))}
        </select>
        {questions.map((question, position) => (
          <label key={position}>
            {t(labels[position])}
            <textarea
              className="text-input"
              rows={3}
              maxLength={questionLimit}
              value={question}
              onChange={(event) => {
                const value = event.target.value;
                setEdits((current) => ({
                  ...current,
                  [active]: { ...current[active], [position]: value },
                }));
                setCopyStatus(undefined);
              }}
            />
          </label>
        ))}
        <div className="button-row">
          <button
            className="button secondary"
            type="button"
            disabled={!nonempty.length}
            onClick={() => void copy()}
          >
            {t("Copy questions")}
          </button>
          <button
            className="button secondary"
            type="button"
            disabled={!nonempty.length}
            onClick={() =>
              downloadFile(
                "rolefoundry-interviewer-questions.txt",
                output,
                "text/plain;charset=utf-8",
              )
            }
          >
            {t("Download questions")}
          </button>
        </div>
        {copyStatus?.text === output && (
          <p role="status">
            {copyStatus.result === "copied"
              ? t("Questions copied.")
              : t("Copy is unavailable. You can download the questions.")}
          </p>
        )}
      </div>
    </details>
  );
}
