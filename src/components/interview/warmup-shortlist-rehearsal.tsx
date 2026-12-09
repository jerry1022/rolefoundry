"use client";

import Link from "next/link";
import {
  courseShortlistAnchor,
  setShortlistRehearsal,
  useCourseShortlist,
} from "@/lib/course-shortlist";
import { useI18n } from "@/lib/i18n";
import type { LearningCourse } from "@/modules/learning/model";

export function WarmupShortlistRehearsal({
  course,
  evidenceReady,
}: {
  course: Pick<LearningCourse, "id" | "versionId" | "version">;
  evidenceReady: boolean;
}) {
  const { t } = useI18n();
  const { courses, persistent } = useCourseShortlist();
  const saved = courses.find(({ id }) => id === course.id);
  if (!saved) return null;
  const rehearsed = saved.rehearsal?.versionId === course.versionId;
  const outdated = saved.rehearsal !== undefined && saved.rehearsal.version > course.version;
  const canRecord = !rehearsed && !outdated;

  return (
    <div className="notice" aria-live="polite">
      <p>
        {outdated
          ? t("This course was updated. Rehearse the current version.")
          : rehearsed
            ? persistent
              ? t("Rehearsal recorded in this browser. Download your answer to keep it.")
              : t("Rehearsal recorded in this tab. Download your answer to keep it.")
            : t("Record your rehearsal after writing what you did and one result you can discuss.")}
      </p>
      {(canRecord || persistent) && (
        <div className="button-row">
          {!canRecord ? (
            <Link
              href={`/courses/#${courseShortlistAnchor}`}
              target="_blank"
              rel="noopener noreferrer"
              prefetch={false}
              className="text-link"
            >
              {t("Open course shortlist")}
              <span className="sr-only"> · {t("Opens in a new tab")}</span>
            </Link>
          ) : (
            <button
              type="button"
              className="button secondary"
              disabled={!evidenceReady}
              onClick={() => setShortlistRehearsal(course, true)}
            >
              {t("Mark rehearsal complete")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
