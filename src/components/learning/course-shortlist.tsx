"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { z } from "zod";
import { useI18n } from "@/lib/i18n";
import { ApplicationError } from "@/modules/platform/errors";
import { courseWorkSampleHref, publicCoursePracticeHref } from "@/modules/learning/course-links";
import { courseWorkSample } from "@/modules/learning/course-work-samples";
import type { LearningCourse } from "@/modules/learning/model";
import type { CourseCatalog } from "@/modules/learning/ports";
import { isReviewedDeepLearningCourse } from "@/modules/learning/role-resources";

const key = "rolefoundry:course-shortlist:v1";
const changed = "rolefoundry:course-shortlist-changed";
const empty = "[]";
export const courseShortlistLimit = 6;
const schema = z
  .array(z.object({ id: z.uuid(), title: z.string().min(1).max(200) }).strict())
  .max(courseShortlistLimit)
  .refine((rows) => new Set(rows.map(({ id }) => id)).size === rows.length);
type SavedCourse = z.infer<typeof schema>[number];
let browserFallback: string | undefined;

function read() {
  if (browserFallback !== undefined) return browserFallback;
  try {
    return localStorage.getItem(key) ?? empty;
  } catch {
    return empty;
  }
}

function subscribe(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(changed, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(changed, onChange);
  };
}

function parse(raw: string): SavedCourse[] {
  if (raw.length > 4096) return [];
  try {
    return schema.safeParse(JSON.parse(raw)).data ?? [];
  } catch {
    return [];
  }
}

export function useCourseShortlist() {
  const snapshot = useSyncExternalStore(subscribe, read, () => empty);
  return { courses: useMemo(() => parse(snapshot), [snapshot]), persistent: !browserFallback };
}

export function toggleShortlistedCourse(course: SavedCourse) {
  const rows = parse(read());
  const next = schema.safeParse(
    rows.some(({ id }) => id === course.id)
      ? rows.filter(({ id }) => id !== course.id)
      : [...rows, { id: course.id, title: course.title }],
  );
  if (!next.success) return;
  const serialized = JSON.stringify(next.data);
  try {
    if (next.data.length) localStorage.setItem(key, serialized);
    else localStorage.removeItem(key);
    browserFallback = undefined;
  } catch {
    browserFallback = serialized;
  }
  window.dispatchEvent(new Event(changed));
}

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
  const [open, setOpen] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [resolved, setResolved] = useState<{
    saved: SavedCourse[];
    courses: (LearningCourse | "unavailable" | "retry")[];
  }>();
  useEffect(() => {
    if (!open || !courses.length) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]);
    void Promise.all(
      courses.map(async ({ id }) => {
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
      if (!controller.signal.aborted) setResolved({ saved: courses, courses: current });
    });
    return () => controller.abort();
  }, [attempt, catalog, courses, open]);
  function reload() {
    setResolved(undefined);
    setAttempt((value) => value + 1);
  }

  if (!courses.length) return null;
  const current = resolved?.saved === courses ? resolved.courses : undefined;
  return (
    <details className="panel" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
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
      <ul>
        {courses.map((saved, index) => {
          const course = current?.[index];
          const reviewed = course && typeof course === "object" ? course : null;
          const workSample = reviewed && courseWorkSample(reviewed);
          const practice = reviewed && publicCoursePracticeHref(reviewed, location);
          return (
            <li key={saved.id}>
              <strong>{reviewed?.title ?? saved.title}</strong>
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
