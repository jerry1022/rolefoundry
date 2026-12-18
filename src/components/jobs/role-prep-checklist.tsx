"use client";
import { useDetailsOpen } from "./use-details-open";

import Link from "next/link";
import {
  browserListHash,
  browserRoleLimit,
  checklistAnchor,
  sameChecklist,
  saveBrowserChecklist,
  useBrowserRoles,
  type BrowserRole,
  type ChecklistChoice,
} from "./browser-roles";
import { lazy, Suspense, useEffect, useState } from "react";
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

const ChecklistCourse = lazy(() => import("./checklist-course"));

// Remount closed when the practice set changes. Only an explicit request should
// trigger a course search, including after restoring a saved checklist.
function ChecklistStudy({ job, indices }: { job: PublishedJob; indices: number[] }) {
  const { t } = useI18n();
  const [show, setShow] = useState(false);
  return (
    <div className="checklist-study">
      <button
        className="text-link"
        type="button"
        aria-expanded={show}
        onClick={() => setShow(!show)}
      >
        {show
          ? t("Hide course suggestions")
          : t("Find a DeepLearning.AI course for my practice list")}
      </button>
      {show && (
        <Suspense fallback={<p role="status">{t("Checking courses for this role…")}</p>}>
          <ChecklistCourse job={job} indices={indices} />
        </Suspense>
      )}
    </div>
  );
}

const choices = {
  later: msg("Decide later"),
  example: msg("I have an example"),
  practice: msg("I need practice"),
  clarify: msg("Ask the employer"),
};
type Choice = ChecklistChoice;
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
  const roles = useBrowserRoles();
  const saved = roles.find((role) => role.id === job.id);
  const outdated = saved && saved.versionId !== job.versionId;
  const full = !saved && roles.length >= browserRoleLimit;
  const stored =
    !outdated && saved?.checklist?.length === job.requirements.length ? saved.checklist : undefined;
  const [draft, setDraft] = useState<{ base?: BrowserRole; steps: Choice[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const conflict = draft && !sameChecklist(draft.base, saved);
  const selection = draft?.steps ?? stored ?? job.requirements.map(() => "later" as const);
  const dirty = draft && !selection.every((step, i) => step === (stored?.[i] ?? "later"));
  function resetDraft() {
    setDraft(null);
    setFailed(false);
  }
  function persist(steps?: Choice[]) {
    if (!saveBrowserChecklist(job, draft ? draft.base : saved, steps)) setFailed(true);
    else resetDraft();
  }
  useEffect(() => {
    let frame: number;
    function resume() {
      if (window.location.hash !== "#" + checklistAnchor || !details.current) return;
      details.current.open = true;
      setOpen(true);
      frame = requestAnimationFrame(() => {
        details.current?.scrollIntoView({ block: "start" });
        details.current?.querySelector("summary")?.focus({ preventScroll: true });
      });
    }
    resume();
    window.addEventListener("hashchange", resume);
    return () => {
      window.removeEventListener("hashchange", resume);
      cancelAnimationFrame(frame);
    };
  }, [details, setOpen]);
  if (!job.requirements.length) return null;
  const title = t("Build my preparation checklist");
  if (!open)
    return (
      <details
        id={checklistAnchor}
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
  const practice = items
    .filter((entry) => entry.choice === "practice")
    .sort(
      (a, b) => Number(b.row.priority === "mandatory") - Number(a.row.priority === "mandatory"),
    );
  const indices = practice.map((item) => item.index);
  const next = practice[0];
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
      id={checklistAnchor}
      ref={details}
      className="role-prep-list"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>{title}</summary>
      <p className="muted">
        {t(
          "Choose a next step for each requirement. If you save, anyone using this browser can see the role and your choices. Questions you type stay on this page.",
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
                  const steps = [...selection];
                  steps[index] = value;
                  setDraft({ base: draft ? draft.base : saved, steps });
                  setFailed(false);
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
      <div className="checklist-save">
        <span aria-live="polite">
          {conflict
            ? t("Saved choices changed in another tab. Load them before editing again.")
            : outdated
              ? t(
                  "This role has changed. Replace the saved version in your browser list before saving new choices.",
                )
              : full
                ? t("Your browser list is full. Remove a role before saving this checklist.")
                : failed
                  ? t("Could not save changes. Check browser storage or download your checklist.")
                  : dirty
                    ? t("Unsaved choices")
                    : stored
                      ? t("Choices saved in this browser")
                      : null}
        </span>
        {conflict ? (
          <button type="button" className="button secondary" onClick={resetDraft}>
            {t("Load latest choices")}
          </button>
        ) : (
          !outdated &&
          !full && (
            <>
              {(!stored || dirty) && (
                <button
                  type="button"
                  className="button"
                  disabled={!reviewed}
                  onClick={() => persist(selection)}
                >
                  {stored ? t("Update saved choices") : t("Save role and choices in this browser")}
                </button>
              )}
              {stored && (
                <button
                  type="button"
                  className="text-link"
                  onClick={() => {
                    if (
                      window.confirm(
                        t(
                          "Clear the checklist? The saved role and application progress will stay in this browser.",
                        ),
                      )
                    )
                      persist();
                  }}
                >
                  {t("Clear saved choices")}
                </button>
              )}
            </>
          )
        )}
        {(stored || outdated || full) && (
          <Link className="text-link" prefetch={false} href={"/jobs/" + browserListHash(locale)}>
            {t("View my browser list")}
          </Link>
        )}
      </div>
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
          <ChecklistStudy key={indices.join(",")} job={job} indices={indices} />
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
