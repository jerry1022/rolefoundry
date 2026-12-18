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
import type { PublishedJob } from "@/modules/jobs/model";
import {
  publicRoleRequirementHref,
  requirementExerciseHref,
  requirementPracticeHref,
} from "@/modules/jobs/requirement-focus";
import { labelsForLocale, skillLabel } from "@/modules/skills/model";
import { catalogCourseHref } from "@/modules/learning/course-referral";
import { courseLessons } from "@/modules/learning/course-lessons";
import { localizedCourseText } from "@/modules/learning/model";
import type { CourseCatalog } from "@/modules/learning/ports";
import {
  courseForTarget,
  practiceRequirements,
  type PracticeRequirement,
} from "@/modules/learning/role-course-picker";
import OpeningPicker from "../jobs/opening-picker";
import styles from "../jobs/opening-picker.module.css";

const jobs = createCatalogClient();
type Catalog = Pick<CourseCatalog, "list">;

export default function RoleCoursePicker({ catalog }: { catalog: Catalog }) {
  const { t } = useI18n();
  return (
    <OpeningPicker
      jobs={jobs}
      heading="h2"
      label={t("Target role for course suggestions")}
      prompt={t(
        "Pick a role and a mandatory requirement. Check the original posting before applying.",
      )}
    >
      {(job) => <TargetPractice key={job.versionId} job={job} catalog={catalog} />}
    </OpeningPicker>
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
  fromChecklist?: boolean;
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

function TargetCourse({
  job,
  target,
  catalog,
  choice,
  newTab,
  fromChecklist,
}: Props & { choice: number }) {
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
        <a
          className="text-link"
          href={catalogCourseHref(course, fromChecklist ? "role_checklist" : "course_picker")}
          rel="noopener noreferrer"
          target="_blank"
        >
          {fromChecklist && "DeepLearning.AI · "}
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
