"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import { createCatalogClient } from "@/modules/jobs/adapters/http-client";
import { localizedJobText, type PublishedJob } from "@/modules/jobs/model";
import { publicRoleRequirementHref } from "@/modules/jobs/requirement-focus";
import { compareCourseOpenings } from "@/modules/learning/course-openings";
import type { LearningCourse } from "@/modules/learning/model";
import { labelsForLocale, skillLabel } from "@/modules/skills/model";
import { browserRolesAnchor, useBrowserRoles } from "../jobs/browser-roles";
import { CoursePracticeSession } from "./course-practice-session";
import styles from "./course-openings.module.css";

const catalog = createCatalogClient();

export default function CourseOpenings({
  courses,
  initialLocation,
}: {
  courses: LearningCourse[];
  initialLocation: string;
}) {
  const { t } = useI18n();
  const saved = useBrowserRoles();
  const [savedOnly, setSavedOnly] = useState(false);
  const locationInput = useRef<HTMLInputElement>(null);
  const [location, setLocation] = useState(initialLocation);
  const [result, setResult] = useState<{ jobs: PublishedJob[]; now: number; more: boolean }>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (failed) return;
    const controller = new AbortController();
    // A lazy panel may unmount and mount again in the same turn. Only the
    // surviving effect should consume the initial request (including a failure).
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      void catalog
        .list(
          { q: "", sort: "newest", limit: 50 },
          AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
        )
        .then((page) => {
          if (!controller.signal.aborted)
            setResult({ jobs: page.data, now: Date.now(), more: Boolean(page.nextCursor) });
        })
        .catch(() => {
          if (!controller.signal.aborted) setFailed(true);
        });
    });
    return () => controller.abort();
  }, [failed]);
  const report = useMemo(
    () =>
      result &&
      compareCourseOpenings(
        courses,
        result.jobs,
        location,
        result.now,
        savedOnly ? saved : undefined,
      ),
    [courses, result, location, savedOnly, saved],
  );
  if (failed)
    return (
      <button className="text-link" type="button" onClick={() => setFailed(false)}>
        {t("Job list unavailable. Retry search")}
      </button>
    );
  if (!report || !result) return <p role="status">{t("Loading public requirements…")}</p>;
  return (
    <section className={styles.section} aria-label={t("Course and job comparison")}>
      <p>
        {t(
          "Based on shared mandatory skill tags in the loaded jobs. Each job counts once per course. Check the original requirements and availability before applying.",
        )}
      </p>
      {result.more && <p className="muted">{t("This sample uses the first 50 results only.")}</p>}
      {(saved.length > 0 || savedOnly) && (
        <div className={styles.saved}>
          <label>
            <input
              type="checkbox"
              checked={savedOnly}
              onChange={(event) => {
                if (!event.currentTarget.checked && !saved.length) locationInput.current?.focus();
                setSavedOnly(event.currentTarget.checked);
              }}
            />
            {t("Only roles saved in this browser")}
          </label>
          {savedOnly && (
            <>
              <p aria-live="polite">
                {t("Saved versions in this sample · {count} of {total}", {
                  count: report.total,
                  total: saved.length,
                })}
                {report.updated > 0 && (
                  <> · {t("Updated roles excluded · {count}", { count: report.updated })}</>
                )}
              </p>
              <Link
                className="text-link"
                prefetch={false}
                href={"/jobs/#" + browserRolesAnchor}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("View browser list")}
                <span className="sr-only"> · {t("Opens in a new tab")}</span>
              </Link>
            </>
          )}
        </div>
      )}
      <label>
        {t("Filter these examples by location")}
        <input
          ref={locationInput}
          type="search"
          className="text-input"
          autoComplete="off"
          maxLength={200}
          value={location}
          placeholder={t("City or region")}
          onChange={(event) => setLocation(event.currentTarget.value)}
        />
      </label>
      <p role="status">
        {t("Public roles in this comparison · {count} of {total}", {
          count: report.filtered,
          total: report.total,
        })}
      </p>
      {report.filtered > 0 && (
        <CoursePracticeSession
          key={JSON.stringify([location, savedOnly])}
          jobs={report.sample}
          courses={report.rows.map((row) => row.course)}
        />
      )}
      {report.filtered === 0 ? (
        <p className="muted">
          {savedOnly
            ? t(
                "No saved versions match here. Change the location or turn off the saved role filter.",
              )
            : t("No eligible openings here. Try another location or browse all jobs.")}{" "}
          <Link href="/jobs/" className="text-link" prefetch={false}>
            {t("Search jobs")}
          </Link>
        </p>
      ) : (
        <div className={styles.cards}>
          {report.rows.map((row) => (
            <CourseMatch key={row.course.versionId} row={row} />
          ))}
        </div>
      )}
    </section>
  );
}

function CourseMatch({ row }: { row: ReturnType<typeof compareCourseOpenings>["rows"][number] }) {
  const { course, examples, count } = row;
  const { t, locale } = useI18n();
  const [choice, setChoice] = useState("");
  const example = examples.find((item) => item.job.versionId === choice) ?? examples[0];
  const requirement = example?.job.requirements[example.index];
  const name = (job: PublishedJob) =>
    [job.company, localizedJobText(job, locale).title, job.location].filter(Boolean).join(" · ");
  const tab = <span className="sr-only"> · {t("Opens in a new tab")}</span>;
  return (
    <article className={styles.card}>
      <h3>{course.title}</h3>
      <p className="muted">
        {t(course.difficulty)} ·{" "}
        {t("Hands-on practice · {minutes} min", { minutes: course.practice.minutes })}
      </p>
      <strong>{t("Roles sharing a required skill · {count}", { count })}</strong>
      {!example || !requirement ? (
        row.related.length ? null : (
          <p>{t("No shared tags in this sample. Other jobs may need these skills.")}</p>
        )
      ) : (
        <>
          {examples.length === 1 ? (
            <p>{name(example.job)}</p>
          ) : (
            <label>
              {t("Example opening for {course}", { course: course.title })}
              <select
                className="text-input"
                value={example.job.versionId}
                onChange={(event) => setChoice(event.currentTarget.value)}
              >
                {examples.map(({ job }) => (
                  <option key={job.id} value={job.versionId}>
                    {name(job)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {examples.length > 1 && <p>{name(example.job)}</p>}
          <small className="muted">
            {example.recent ? t("Source verified in the past 7 days") : t("No recent verification")}
          </small>
          <blockquote lang="en">{requirement.text}</blockquote>
          <Link
            prefetch={false}
            className="text-link"
            href={publicRoleRequirementHref(example.job, example.index)}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("Review public role")}
            {tab}
          </Link>
          <Link
            prefetch={false}
            className="text-link"
            href={example.practice}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("Practice {skill} for this opening", {
              skill: skillLabel(
                example.skill,
                labelsForLocale(locale, {
                  en: requirement.skillLabels,
                  zhTw: requirement.skillLabelsZhTw,
                }),
              ),
            })}
            {tab}
          </Link>
        </>
      )}
      {row.related.length > 0 && (
        <details className={styles.related}>
          <summary>
            {t("Related untagged requirements · {count}", { count: row.related.length })}
          </summary>
          <p className="muted">
            {t(
              "These excerpts mention the topic. Check the exact wording. They do not increase the skill tag count.",
            )}
          </p>
          {row.related.map((item) => (
            <div className={styles.excerpt} key={item.job.versionId + "-" + item.index}>
              <p>{name(item.job)}</p>
              <blockquote lang="en">{item.job.requirements[item.index].text}</blockquote>
              <Link
                className="text-link"
                prefetch={false}
                href={publicRoleRequirementHref(item.job, item.index)}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("Review public role")}
                <span className="sr-only">
                  {" "}
                  · {name(item.job)} · {item.index + 1}
                </span>
                {tab}
              </Link>
              <Link
                className="text-link"
                prefetch={false}
                href={item.practice}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("Rehearse this excerpt with the course")}
                <span className="sr-only">
                  {" "}
                  · {name(item.job)} · {item.index + 1}
                </span>
                {tab}
              </Link>
            </div>
          ))}
        </details>
      )}
    </article>
  );
}
