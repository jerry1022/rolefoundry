"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { workshops } from "@/lib/requirement-workshops";
import { useI18n } from "@/lib/i18n";
import {
  courseShortlistLimit,
  toggleShortlistedCourse,
  useCourseShortlist,
} from "@/lib/course-shortlist";
import { createCatalogClient } from "@/modules/jobs/adapters/http-client";
import { localizedJobText, type PublishedJob } from "@/modules/jobs/model";
import {
  publicRoleRequirementHref,
  requirementExerciseHref,
  requirementPracticeHref,
} from "@/modules/jobs/requirement-focus";
import { searchSkills } from "@/modules/jobs/search-skills";
import { hasRecentSourceValidation } from "@/modules/jobs/source-checks";
import { labelsForLocale, skillLabel } from "@/modules/skills/model";
import { courseLessons } from "@/modules/learning/course-lessons";
import { localizedCourseText } from "@/modules/learning/model";
import type { CourseCatalog } from "@/modules/learning/ports";
import {
  courseForTarget,
  practiceRequirements,
  type PracticeRequirement,
} from "@/modules/learning/role-course-picker";
import { useBrowserRoles } from "../jobs/browser-roles";
import styles from "./role-course-picker.module.css";

const jobs = createCatalogClient();
type Catalog = Pick<CourseCatalog, "list">;

export default function RoleCoursePicker({ catalog }: { catalog: Catalog }) {
  const { t, locale } = useI18n();
  const saved = useBrowserRoles();
  const [selected, setSelected] = useState("");
  const [failed, setFailed] = useState(false);
  const [sample, setSample] = useState<{ jobs: PublishedJob[]; more: boolean; now: number }>();
  useEffect(() => {
    if (failed) return;
    const controller = new AbortController();
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      void jobs
        .list(
          { q: "", sort: "newest", limit: 50 },
          AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
        )
        .then((page) => {
          if (controller.signal.aborted) return;
          const now = Date.now();
          setSample({ jobs: searchSkills(page.data, now).eligible, now, more: !!page.nextCursor });
        })
        .catch(() => {
          if (!controller.signal.aborted) setFailed(true);
        });
    });
    return () => controller.abort();
  }, [failed]);
  if (failed)
    return (
      <button className="text-link" type="button" onClick={() => setFailed(false)}>
        {t("Job list unavailable. Retry search")}
      </button>
    );
  if (!sample) return <p role="status">{t("Loading public requirements…")}</p>;
  const current = sample.jobs.find((job) => job.versionId === selected);
  const isSaved = (job: PublishedJob) =>
    saved.some((row) => row.id === job.id && row.versionId === job.versionId);
  const title = (job: PublishedJob) =>
    [job.company, localizedJobText(job, locale).title, job.location].filter(Boolean).join(" · ");
  return (
    <div className={styles.picker}>
      <p>
        {t("Pick a role and a mandatory requirement. Check the original posting before applying.")}
      </p>
      {sample.more && <p className="muted">{t("This sample uses the first 50 results only.")}</p>}
      {sample.jobs.length ? (
        <label>
          {t("Target role for course suggestions")}
          <select
            className="text-input"
            value={selected}
            onChange={(event) => setSelected(event.target.value)}
          >
            <option value="">{t("Choose a published role")}</option>
            {[...sample.jobs]
              .sort((a, b) => Number(isSaved(b)) - Number(isSaved(a)))
              .map((job) => (
                <option key={job.versionId} value={job.versionId}>
                  {isSaved(job) ? t("Saved in this browser.") + " · " : ""}
                  {title(job)}
                </option>
              ))}
          </select>
        </label>
      ) : (
        <p role="status">{t("No published roles available")}</p>
      )}
      {current && (
        <>
          <h2>{title(current)}</h2>
          <span className="muted">
            {hasRecentSourceValidation(current.sources, sample.now)
              ? t("Source verified in the past 7 days")
              : t("No recent verification")}
          </span>
          <TargetPractice key={current.versionId} job={current} catalog={catalog} />
        </>
      )}
      <Link href="/jobs/" prefetch={false} className="text-link">
        {t("Search jobs")}
      </Link>
    </div>
  );
}

function TargetPractice({ job, catalog }: { job: PublishedJob; catalog: Catalog }) {
  const { t } = useI18n();
  const requirements = useMemo(() => practiceRequirements(job), [job]);
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      requirements.findIndex((row) => row.topics.length || row.skills.length),
    ),
  );
  const target = requirements[index];
  if (!target)
    return (
      <Link className="text-link" href={`/roles/${job.id}/`} prefetch={false}>
        {t("Review public role")}
      </Link>
    );
  return (
    <>
      <label>
        {t("Which requirement do you want to practice?")}
        <select
          className="text-input"
          value={index}
          onChange={(event) => setIndex(Number(event.target.value))}
        >
          {requirements.map((row, i) => (
            <option key={row.index} value={i}>
              {i + 1} · {row.requirement.text}
            </option>
          ))}
        </select>
      </label>
      <blockquote>{target.requirement.text}</blockquote>
      <Link
        className="text-link"
        href={publicRoleRequirementHref(job, target.index)}
        prefetch={false}
        target="_blank"
        rel="noopener noreferrer"
      >
        {t("Review public role")}
        <span className="sr-only"> · {t("Opens in a new tab")}</span>
      </Link>
      <RequirementOptions key={target.index} target={target} job={job} catalog={catalog} />
    </>
  );
}

type Props = {
  target: PracticeRequirement;
  job: Pick<PublishedJob, "id" | "versionId">;
  catalog: Catalog;
  newTab?: boolean;
};
const externalTab = { target: "_blank", rel: "noopener noreferrer" } as const;

export function RequirementOptions(props: Props) {
  const { t, locale } = useI18n();
  const { job, target } = props;
  const [choice, setChoice] = useState(0);
  const { skillLabels, skillLabelsZhTw } = target.requirement;
  const labels = labelsForLocale(locale, { en: skillLabels, zhTw: skillLabelsZhTw });
  const options = [
    ...target.topics.map((topic) =>
      t("Topic in the requirement · {topic}", { topic: topic.query }),
    ),
    ...target.skills.map((skill) => {
      const value = t(skillLabel(skill, labels));
      return target.requirement.priority === "mandatory"
        ? t("Required skill · {skill}", { skill: value })
        : t("Preferred skill · {skill}", { skill: value });
    }),
  ];
  return (
    <>
      {options.length ? (
        <>
          {options.length > 1 ? (
            <label>
              {t("Choose a study topic")}
              <select
                className="text-input"
                value={choice}
                onChange={(event) => setChoice(Number(event.target.value))}
              >
                {options.map((label, i) => (
                  <option key={i} value={i}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <strong>{options[0]}</strong>
          )}
          <TargetCourse key={choice} {...props} choice={choice} />
        </>
      ) : (
        <p>{t("No reviewed course mapping for this requirement. You can still rehearse it.")}</p>
      )}
      <Link
        className="text-link"
        {...(props.newTab && externalTab)}
        href={requirementPracticeHref(job, target.index)}
        prefetch={false}
      >
        {t("Practice this requirement")}
        {props.newTab && <span className="sr-only"> · {t("Opens in a new tab")}</span>}
      </Link>
    </>
  );
}

function TargetCourse({ job, target, catalog, choice, newTab }: Props & { choice: number }) {
  const { t, locale } = useI18n();
  const shortlist = useCourseShortlist();
  const [failed, setFailed] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof courseForTarget>>>();
  useEffect(() => {
    if (failed) return;
    const controller = new AbortController();
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      void courseForTarget(
        catalog,
        job,
        target,
        choice,
        AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
      )
        .then((value) => {
          if (!controller.signal.aborted) setResult(value);
        })
        .catch(() => {
          if (!controller.signal.aborted) setFailed(true);
        });
    });
    return () => controller.abort();
  }, [job, target, catalog, choice, failed]);
  if (failed)
    return (
      <button type="button" className="text-link" onClick={() => setFailed(false)}>
        {t("Retry course suggestions")}
      </button>
    );
  if (result === undefined) return <p role="status">{t("Checking courses for this role…")}</p>;
  if (!result)
    return (
      <p role="status">
        {t("No reviewed course mapping for this requirement. You can still rehearse it.")}
      </p>
    );
  const { course, href, lesson } = result;
  const hint = newTab && <span className="sr-only"> · {t("Opens in a new tab")}</span>;
  const topic = target.topics[choice];
  const workshop = topic && workshops[topic.key];
  const text = localizedCourseText(course, locale);
  const shortlisted = shortlist.courses.some((row) => row.id === course.id);
  return (
    <article>
      <h3>
        <a className="text-link" href={course.url} rel="noopener noreferrer" target="_blank">
          {course.title}
          <span className="sr-only"> · {t("Opens in a new tab")}</span>
        </a>
      </h3>
      {lesson && (
        <p>
          {t("Recommended lesson")} · {courseLessons[lesson].title} ·{" "}
          {t("{minutes} minutes", { minutes: courseLessons[lesson].minutes })}
        </p>
      )}
      <p className={styles.duration}>
        {t(course.difficulty)} ·{" "}
        {t("Hands-on practice · {minutes} min", { minutes: course.practice.minutes })}
      </p>
      <p lang={text.lang}>{text.practicePrompt}</p>
      <div className="button-row">
        <Link className="button primary" href={href} prefetch={false} {...(newTab && externalTab)}>
          {t("Rehearse this excerpt with the course")}
          {hint}
        </Link>
        {workshop && (
          <Link
            className="button secondary"
            {...(newTab && externalTab)}
            href={requirementExerciseHref(workshop.path, job, target.index)}
            prefetch={false}
          >
            {t(workshop.label)}
            {hint}
          </Link>
        )}
        <button
          type="button"
          className="button secondary"
          aria-pressed={shortlisted}
          disabled={!shortlisted && shortlist.courses.length >= courseShortlistLimit}
          onClick={() => toggleShortlistedCourse(course)}
        >
          {shortlisted ? t("Shortlisted in this browser") : t("Shortlist course")}
        </button>
      </div>
    </article>
  );
}
