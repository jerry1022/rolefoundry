"use client";

import Link from "next/link";
import { useState } from "react";
import { downloadFile } from "@/lib/download-file";
import { msg, useI18n } from "@/lib/i18n";
import { localizedJobText, type PublishedJob } from "@/modules/jobs/model";
import {
  publicRoleRequirementHref,
  requirementPracticeHref,
} from "@/modules/jobs/requirement-focus";
import {
  courseWorkSampleForRequirement,
  courseWorkSampleRequirementHref,
} from "@/modules/learning/course-work-samples";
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
  const [open, setOpen] = useState(false);
  const [selection, setSelection] = useState<Record<number, Choice>>({});
  if (!job.requirements.length) return null;
  const title = t("Build my preparation checklist");
  if (!open)
    return (
      <details className="role-prep-list" onToggle={(event) => setOpen(event.currentTarget.open)}>
        <summary>{title}</summary>
      </details>
    );
  const items = job.requirements.map((row, index) => {
    const choice = selection[index] ?? "later";
    const project = choice === "practice" && courseWorkSampleForRequirement(row);
    const path = project
      ? courseWorkSampleRequirementHref(project, job, index)
      : choice === "practice"
        ? requirementPracticeHref(job, index)
        : publicRoleRequirementHref(job, index);
    const priority = row.priority === "mandatory" ? t("Mandatory") : t("Preferred");
    return { index, row, priority, choice, path, project };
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
    const absolute = (href: string) =>
      new URL((process.env.NEXT_PUBLIC_BASE_PATH || "") + href, window.location.origin).href;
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
        ...rows.flatMap(({ row, priority, path, index, project }) => [
          `[ ] ${priority} · ${row.text}`,
          absolute(publicRoleRequirementHref(job, index)),
          ...(choice === "practice"
            ? [
                project
                  ? t("Build a project for this requirement")
                  : t("Practice this requirement"),
                absolute(path),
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
        absolute(`/roles/${job.id}/`),
        summary,
        "",
        ...sections,
      ].join("\n"),
      "text/plain;charset=utf-8",
    );
  }
  return (
    <details className="role-prep-list" onToggle={(event) => setOpen(event.currentTarget.open)}>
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
            {choice !== "later" && <p className="muted">{t(actionPrompts[choice])}</p>}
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
            {next.project
              ? t("Build a project for this requirement")
              : t("Practice this requirement")}
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </Link>
        </div>
      )}
      <button className="button secondary" type="button" onClick={download}>
        {t("Download my checklist")}
      </button>
    </details>
  );
}
