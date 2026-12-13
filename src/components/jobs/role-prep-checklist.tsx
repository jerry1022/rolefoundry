"use client";
import { useDetailsOpen } from "./use-details-open";

import Link from "next/link";
import { useState } from "react";
import { downloadFile } from "@/lib/download-file";
import { msg, useI18n, useLocaleChange } from "@/lib/i18n";
import { localizedJobText, type PublishedJob } from "@/modules/jobs/model";
import {
  publicRoleRequirementHref,
  requirementPracticeHref,
} from "@/modules/jobs/requirement-focus";
import { roleRequirementExercise } from "@/lib/requirement-workshops";
import { PracticeCalendar, publicPracticeUrl } from "./practice-calendar";
import { RequirementInquiry } from "./requirement-inquiry";
import "./role-prep-checklist.css";

const choices = {
  later: msg("Decide later"),
  example: msg("I have an example"),
  practice: msg("I need practice"),
  clarify: msg("Ask the employer"),
};
type Choice = keyof typeof choices;
const actionPrompts = {
  example: msg("Describe your contribution, the result and how you measured it."),
  practice: msg("Try a small task, record a result and explain one limitation."),
  clarify: msg("How would your team assess this in the first three months?"),
  later: msg("Review the requirement and choose an example or a question."),
};

export function RolePrepChecklist({ job }: { job: PublishedJob }) {
  const { t, locale } = useI18n();
  const { loading } = useLocaleChange();
  const { details, open, setOpen } = useDetailsOpen(false);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [selection, setSelection] = useState<Record<number, Choice>>({});
  if (!job.requirements.length) return null;
  const title = t("Build my preparation checklist");
  if (!open)
    return (
      <details
        ref={details}
        className="role-prep-list"
        onToggle={(event) => setOpen(event.currentTarget.open)}
      >
        <summary>{title}</summary>
      </details>
    );
  const items = job.requirements.map((row, index) => {
    const choice = selection[index] ?? "later";
    const exercise = choice === "practice" ? roleRequirementExercise(job, index) : undefined;
    const path =
      choice === "practice"
        ? (exercise?.href ?? requirementPracticeHref(job, index))
        : publicRoleRequirementHref(job, index);
    const priority = row.priority === "mandatory" ? t("Mandatory") : t("Preferred");
    return { index, row, priority, choice, path, exercise };
  });
  const reviewed = items.filter((entry) => entry.choice !== "later").length;
  const practice = items.filter((entry) => entry.choice === "practice");
  const next = practice.find((item) => item.row.priority === "mandatory") ?? practice[0];
  const summary = t("{reviewed} of {total} reviewed · {count} to practice", {
    reviewed,
    total: items.length,
    count: practice.length,
  });
  function download() {
    const order: Choice[] = ["practice", "clarify", "example", "later"];
    const sections = order.flatMap((choice) => {
      const rows = items
        .filter((item) => item.choice === choice)
        .sort(
          (a, b) => Number(b.row.priority === "mandatory") - Number(a.row.priority === "mandatory"),
        );
      if (!rows.length) return [];
      return [
        t(choices[choice]),
        t(actionPrompts[choice]),
        "",
        ...rows.flatMap(({ row, priority, path, index, exercise }) => [
          `[ ] ${priority} · ${row.text}`,
          publicPracticeUrl(publicRoleRequirementHref(job, index)),
          ...(choice === "practice"
            ? [
                exercise ? t(exercise.label) : t("Practice this requirement"),
                publicPracticeUrl(path),
              ]
            : []),
          "",
        ]),
      ];
    });
    downloadFile(
      "rolefoundry-preparation-checklist.txt",
      [
        t("Preparation checklist"),
        localizedJobText(job, locale).title + " · " + job.company,
        publicPracticeUrl(`/roles/${job.id}/`),
        summary,
        "",
        ...sections,
      ].join("\n"),
      "text/plain;charset=utf-8",
    );
  }
  return (
    <details
      ref={details}
      className="role-prep-list"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>{title}</summary>
      <p className="muted">
        {t(
          "Choose a next step for each requirement. Your choices stay on this page. Download the checklist before leaving.",
        )}
      </p>
      <ol>
        {items.map(({ index, row, priority, choice }) => (
          <li key={index}>
            <label>
              <strong>{priority}</strong>
              <span lang="en">{row.text}</span>
              <select
                className="text-input"
                value={choice}
                onChange={(event) => {
                  const value = event.currentTarget.value as Choice;
                  setSelection((prev) => ({ ...prev, [index]: value }));
                }}
              >
                {Object.entries(choices).map(([value, label]) => (
                  <option key={value} value={value}>
                    {t(label)}
                  </option>
                ))}
              </select>
            </label>
            {choice === "clarify" ? (
              <RequirementInquiry
                job={job}
                index={index}
                edit={edits[`${index}-${locale}`]}
                onEdit={(text) => setEdits((prev) => ({ ...prev, [`${index}-${locale}`]: text }))}
              />
            ) : choice !== "later" ? (
              <p className="muted">{t(actionPrompts[choice])}</p>
            ) : null}
          </li>
        ))}
      </ol>
      <p role="status">{summary}</p>
      {next && (
        <div className="role-prep-next">
          <strong>{t("Practice this one first")}</strong>
          <p lang="en">{next.row.text}</p>
          <Link
            className="text-link"
            prefetch={false}
            href={next.path}
            target="_blank"
            rel="noopener noreferrer"
          >
            {next.exercise ? t(next.exercise.label) : t("Practice this requirement")}
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </Link>
          <PracticeCalendar
            key={next.path}
            exercise={next.path}
            requirement={publicRoleRequirementHref(job, next.index)}
          />
        </div>
      )}
      <button
        className="button secondary"
        type="button"
        disabled={loading !== null}
        onClick={download}
      >
        {t("Download my checklist")}
      </button>
    </details>
  );
}
