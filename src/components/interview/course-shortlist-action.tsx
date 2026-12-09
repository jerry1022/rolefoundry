"use client";

import { useEffect, useRef, useState } from "react";
import {
  addShortlistedCourse,
  courseShortlistAnchor,
  courseShortlistLimit,
  useCourseShortlist,
} from "@/lib/course-shortlist";
import { useI18n } from "@/lib/i18n";
import type { InterviewReport } from "@/modules/interview/model";
import { createCourseClient } from "@/modules/learning/adapters/http-client";
import { isReviewedDeepLearningCourse } from "@/modules/learning/role-resources";
import { ApplicationError } from "@/modules/platform/errors";
import { GuardedLink as Link } from "../ui/navigation-guard";

const catalog = createCourseClient();
type Notice = "unavailable" | "retry" | null;

export function InterviewCourseShortlist({
  course,
}: {
  course: InterviewReport["courses"][number];
}) {
  const { t } = useI18n();
  const { courses } = useCourseShortlist();
  const pending = useRef<AbortController | null>(null);
  const [checking, setChecking] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const saved = courses.some(({ id }) => id === course.id);
  const full = courses.length >= courseShortlistLimit;

  useEffect(() => () => pending.current?.abort(), []);

  async function shortlist() {
    if (pending.current || saved || full || notice === "unavailable") return;
    const request = new AbortController();
    pending.current = request;
    setChecking(true);
    setNotice(null);
    try {
      const current = await catalog.find(
        course.id,
        AbortSignal.any([request.signal, AbortSignal.timeout(8000)]),
      );
      if (request.signal.aborted) return;
      if (current.id !== course.id || !isReviewedDeepLearningCourse(current)) {
        setNotice("unavailable");
        return;
      }
      addShortlistedCourse(current);
    } catch (error) {
      if (!request.signal.aborted) {
        setNotice(
          error instanceof ApplicationError && [404, 410].includes(error.status)
            ? "unavailable"
            : "retry",
        );
      }
    } finally {
      if (!request.signal.aborted) {
        pending.current = null;
        setChecking(false);
      }
    }
  }

  return (
    <div className="interview-actions">
      <button
        className="button secondary"
        type="button"
        onClick={() => void shortlist()}
        aria-disabled={checking || saved || full || notice === "unavailable"}
        aria-label={t("Shortlist {course}", { course: course.title })}
      >
        {saved
          ? t("Shortlisted in this browser")
          : checking
            ? t("Checking shortlisted courses…")
            : t("Shortlist course")}
      </button>
      {(saved || full) && (
        <Link
          className="text-link"
          href={`/courses/#${courseShortlistAnchor}`}
          prefetch={false}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t("Open course shortlist")}
          <span className="sr-only"> · {t("Opens in a new tab")}</span>
        </Link>
      )}
      <span role="status" className="muted">
        {saved
          ? t("Saved in this browser.")
          : notice === "unavailable"
            ? t("This course is no longer available.")
            : notice === "retry"
              ? t("This course could not be checked.")
              : full
                ? t("Course shortlist is full.")
                : ""}
      </span>
    </div>
  );
}
