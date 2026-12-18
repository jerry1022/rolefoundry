"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { type Locale, useI18n } from "@/lib/i18n";
import { createCourseClient } from "@/modules/learning/adapters/http-client";
import { courseSlug } from "@/modules/learning/course-guide";
import { guideCopy } from "@/modules/learning/course-guide-copy";
import { localizedCourseText, type LearningCourse } from "@/modules/learning/model";
import {
  directoryProjectHref,
  projectChoices,
  type DirectoryMatch,
} from "@/modules/learning/skill-directory";
import { directoryCopy } from "@/modules/learning/skill-directory-copy";
import { publicRoleRequirementHref } from "@/modules/jobs/requirement-focus";
import { ApplicationError } from "@/modules/platform/errors";
import { useDetailsOpen } from "../jobs/use-details-open";
import styles from "./skill-directory.module.css";

const catalog = createCourseClient();
type ChoiceProps = { locale: Locale; skills: Map<string, string> };

function ProjectPreview({ row, skills, locale }: { row: DirectoryMatch } & ChoiceProps) {
  const {
    course,
    example: { role, requirement: original },
  } = row;
  const [focus, setFocus] = useState(original.skill);
  const requirement = role.required.find((tag) => tag.skill === focus) ?? original;
  const copy = directoryCopy[locale];
  const [result, setResult] = useState<LearningCourse | "error" | "stale">();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]);
    void catalog
      .find(course.id, signal)
      .then((current) => {
        if (controller.signal.aborted) return;
        const matches =
          current.id === course.id &&
          current.versionId === course.versionId &&
          courseSlug(current) === course.slug &&
          course.skills.every((skill) => current.skills.includes(skill));
        setResult(matches ? current : "stale");
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setResult(error instanceof ApplicationError && error.status === 404 ? "stale" : "error");
      });
    return () => controller.abort();
  }, [course, attempt]);
  if (!result) return <p role="status">{copy.loadingProject}</p>;
  if (result === "stale") return <p role="status">{copy.staleProject}</p>;
  if (result === "error")
    return (
      <div>
        <p role="status">{copy.failedProject}</p>
        <button
          type="button"
          className="text-link"
          onClick={() => {
            setResult(undefined);
            setAttempt((x) => x + 1);
          }}
        >
          {copy.retryProject}
        </button>
      </div>
    );
  const project = localizedCourseText(result, locale);
  const tab = <span className="sr-only"> · {copy.tab}</span>;
  return (
    <>
      <p>
        <strong>{guideCopy[locale].project}</strong>
      </p>
      <p lang={project.lang}>{project.practicePrompt}</p>
      <p>
        <strong>{guideCopy[locale].check}</strong>
      </p>
      <p lang={project.lang}>{project.completionCriteria}</p>
      {row.counts.length > 1 && (
        <label className={styles.focus}>
          {copy.focus}
          <select value={focus} onChange={(event) => setFocus(event.target.value)}>
            {row.counts.map(([skill]) => (
              <option value={skill} key={skill}>
                {skills.get(skill)}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className={styles.links}>
        <Link
          className="button primary"
          prefetch={false}
          target="_blank"
          rel="noopener noreferrer"
          href={directoryProjectHref({ ...row, example: { role, requirement } }, locale)}
        >
          {copy.startProject} · {skills.get(requirement.skill)}
          {tab}
        </Link>
        <Link
          className="text-link"
          prefetch={false}
          href={publicRoleRequirementHref(role, requirement.index)}
          target="_blank"
          rel="noopener noreferrer"
        >
          {copy.example}
          {tab}
        </Link>
        <a className="text-link" href={course.url} target="_blank" rel="noopener noreferrer">
          {copy.study} <ArrowUpRight size={14} aria-hidden="true" />
          {tab}
        </a>
      </div>
    </>
  );
}

export function DirectoryProject({
  rows,
  skills,
  locale,
}: { rows: DirectoryMatch[] } & ChoiceProps) {
  const { t } = useI18n();
  const copy = directoryCopy[locale];
  const { details, open, setOpen } = useDetailsOpen();
  const [minutes, setMinutes] = useState(30);
  const [difficulty, setDifficulty] = useState("");
  const [index, setIndex] = useState(0);
  const { choices, shortest } = projectChoices(rows, minutes, difficulty);
  const current = choices[index];
  const levels = {
    Beginner: t("Beginner"),
    Intermediate: t("Intermediate"),
    Advanced: t("Advanced"),
    Unknown: t("Unknown"),
  };
  return (
    <details
      className={styles.project}
      ref={details}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>{copy.choose}</summary>
      {open && (
        <div className={styles.projectBody}>
          <div className={styles.filters}>
            <label>
              {copy.availableTime}
              <select
                value={minutes}
                onChange={(event) => {
                  setMinutes(Number(event.target.value));
                  setIndex(0);
                }}
              >
                {[15, 25, 30, 45, 60, 90, 120, 180, 240].map((n) => (
                  <option key={n} value={n}>
                    {n} {copy.minutes}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {copy.level}
              <select
                value={difficulty}
                onChange={(event) => {
                  setDifficulty(event.target.value);
                  setIndex(0);
                }}
              >
                <option value="">{copy.allLevels}</option>
                {Object.entries(levels).map(
                  ([id, label]) =>
                    rows.some((row) => row.course.difficulty === id) && (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    ),
                )}
              </select>
            </label>
          </div>
          <p className="muted">{copy.reason}</p>
          {current ? (
            <>
              {choices.length > 1 && (
                <div className={styles.links}>
                  <button
                    className="text-link"
                    type="button"
                    disabled={index === 0}
                    onClick={() => setIndex(index - 1)}
                  >
                    {copy.previousProject}
                  </button>
                  <span>
                    {index + 1} / {choices.length}
                  </span>
                  <button
                    className="text-link"
                    type="button"
                    disabled={index === choices.length - 1}
                    onClick={() => setIndex(index + 1)}
                  >
                    {copy.nextProject}
                  </button>
                </div>
              )}
              <h2 aria-live="polite" lang="en">
                {current.course.title}
              </h2>
              <p className={styles.numbers}>
                {current.course.minutes} {copy.time} · {levels[current.course.difficulty]} ·{" "}
                {current.counts.map(([id]) => skills.get(id)).join(" · ")}
              </p>
              <ProjectPreview
                key={current.course.versionId}
                row={current}
                locale={locale}
                skills={skills}
              />
            </>
          ) : (
            <p role="status">
              {shortest ? copy.moreTime + " " + shortest + " " + copy.minutes : copy.otherLevel}
            </p>
          )}
        </div>
      )}
    </details>
  );
}
