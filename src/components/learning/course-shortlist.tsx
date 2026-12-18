"use client";

import { catalogCourseHref } from "@/modules/learning/course-referral";
import Link from "next/link";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  courseShortlistAnchor,
  courseShortlistLimit,
  setShortlistRehearsal,
  toggleShortlistedCourse,
  type SavedCourse,
} from "@/lib/course-shortlist";
import { useI18n } from "@/lib/i18n";
import { ApplicationError } from "@/modules/platform/errors";
import { courseWorkSampleHref, publicCoursePracticeHref } from "@/modules/learning/course-links";
import { courseWorkSample } from "@/modules/learning/course-work-samples";
import type { LearningCourse } from "@/modules/learning/model";
import type { CourseCatalog } from "@/modules/learning/ports";
import {
  courseraEnrollmentHref,
  isReviewedDeepLearningCourse,
} from "@/modules/learning/role-resources";

const CourseOpenings = lazy(() => import("./course-openings"));

export function CourseShortlist({
  courses,
  catalog,
  location,
  persistent,
}: {
  courses: SavedCourse[];
  catalog: Pick<CourseCatalog, "find">;
  location: string;
  persistent: boolean;
}) {
  const { t, fmt } = useI18n();
  const [compare, setCompare] = useState(false);
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDetailsElement>(null);
  const hasCourses = courses.length > 0;
  const ids = courses.map(({ id }) => id).join(",");
  useEffect(() => {
    if (!hasCourses) return;
    const reveal = () => {
      if (window.location.hash !== `#${courseShortlistAnchor}`) return;
      setOpen(true);
      panel.current?.querySelector("summary")?.focus({ preventScroll: true });
      panel.current?.scrollIntoView({ block: "start" });
    };
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, [hasCourses]);
  const [attempt, setAttempt] = useState(0);
  const [resolved, setResolved] = useState<{
    ids: string;
    courses: (LearningCourse | "unavailable" | "retry")[];
  }>();
  useEffect(() => {
    if (!open || !ids) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]);
    void Promise.all(
      ids.split(",").map(async (id) => {
        try {
          const course = await catalog.find(id, signal);
          return course.id === id && isReviewedDeepLearningCourse(course)
            ? course
            : ("unavailable" as const);
        } catch (problem) {
          return problem instanceof ApplicationError && [404, 410].includes(problem.status)
            ? ("unavailable" as const)
            : ("retry" as const);
        }
      }),
    ).then((current) => {
      if (!controller.signal.aborted) setResolved({ ids, courses: current });
    });
    return () => controller.abort();
  }, [attempt, catalog, ids, open]);
  function reload() {
    setResolved(undefined);
    setAttempt((value) => value + 1);
  }

  if (!courses.length) return null;
  const current = resolved?.ids === ids ? resolved.courses : undefined;
  const reviewedCourses = current?.filter((item) => typeof item === "object") ?? [];
  return (
    <details
      className="panel course-shortlist"
      id={courseShortlistAnchor}
      ref={panel}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        {t("Course shortlist ({count}/{limit})", {
          count: fmt.number(courses.length),
          limit: fmt.number(courseShortlistLimit),
        })}
      </summary>
      <p className="muted">
        {persistent
          ? t("Saved in this browser.")
          : t("Browser storage is unavailable. This shortlist lasts until you reload.")}
      </p>
      {open && !current && <p role="status">{t("Checking shortlisted courses…")}</p>}
      {reviewedCourses.length > 0 && (
        <>
          <button
            type="button"
            className="button secondary"
            aria-expanded={compare}
            onClick={() => setCompare(!compare)}
          >
            {t("Compare courses with public jobs")}
          </button>
          {compare && open && (
            <Suspense fallback={<p role="status">{t("Loading public requirements…")}</p>}>
              <CourseOpenings courses={reviewedCourses} initialLocation={location} />
            </Suspense>
          )}
        </>
      )}
      <ul>
        {courses.map((saved, index) => {
          const course = current?.[index];
          const reviewed = course && typeof course === "object" ? course : null;
          const workSample = reviewed && courseWorkSample(reviewed);
          const enrollment = reviewed && courseraEnrollmentHref(reviewed);
          const rehearsed = reviewed && saved.rehearsal?.versionId === reviewed.versionId;
          const practice = reviewed && publicCoursePracticeHref(reviewed, location);
          return (
            <li key={saved.id}>
              <strong>{reviewed?.title ?? saved.title}</strong>
              {rehearsed && <p className="muted">{t("Rehearsal recorded")}</p>}
              {reviewed && saved.rehearsal && !rehearsed && (
                <p className="muted">
                  {t("This course was updated. Rehearse the current version.")}
                </p>
              )}
              <div className="learning-actions">
                {practice && (
                  <Link
                    className="text-link"
                    href={workSample ? courseWorkSampleHref(practice) : practice}
                    prefetch={false}
                  >
                    {workSample
                      ? t("Build an interview work sample")
                      : t("Practice with this course")}
                  </Link>
                )}
                {reviewed && (
                  <a
                    className="text-link"
                    href={catalogCourseHref(reviewed, "course_catalog")}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t("Open official resource ↗")}
                    <span className="sr-only"> · {t("Opens in a new tab")}</span>
                  </a>
                )}
                {enrollment && (
                  <a
                    className="text-link"
                    href={enrollment}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t("View enrollment on Coursera")}
                    <span className="sr-only"> · {t("Opens in a new tab")}</span>
                  </a>
                )}
                {rehearsed && (
                  <button
                    type="button"
                    className="text-link"
                    aria-label={t("Undo rehearsal for {course}", { course: reviewed.title })}
                    onClick={() => setShortlistRehearsal(reviewed, false)}
                  >
                    {t("Undo rehearsal")}
                  </button>
                )}
                {course === "unavailable" && (
                  <span>{t("This course is no longer available.")}</span>
                )}
                {course === "retry" && <span>{t("This course could not be checked.")}</span>}
                <button
                  type="button"
                  className="text-link"
                  aria-label={t("Remove {course} from course shortlist", { course: saved.title })}
                  onClick={() => toggleShortlistedCourse(saved)}
                >
                  {t("Remove course")}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {current?.includes("retry") && (
        <button type="button" className="button secondary" onClick={reload}>
          {t("Try again")}
        </button>
      )}
    </details>
  );
}
