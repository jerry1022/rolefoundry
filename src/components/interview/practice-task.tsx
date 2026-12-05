"use client";
import { useState } from "react";
import { GuardedLink as Link } from "../ui/navigation-guard";
import { useI18n } from "@/lib/i18n";
import { publicCoursePracticeHref } from "@/modules/learning/course-links";
import {
  practiceUpdateSchema,
  type InterviewReport,
  type InterviewSession,
} from "@/modules/interview/model";
export function InterviewPracticeTask({
  id,
  item,
  course,
  portfolioHref,
  onRetake,
  progress,
  busy,
  onSave,
}: {
  id: string;
  item: InterviewReport["plan"][number];
  course?: InterviewReport["courses"][number];
  portfolioHref?: string;
  onRetake?: () => void;
  progress: InterviewSession["practice"][string] | undefined;
  busy: boolean;
  onSave: (evidenceUrl: string, reviewed: boolean) => void;
}) {
  const { t, fmt } = useI18n();
  const [url, setUrl] = useState(progress?.evidenceUrl ?? "");
  const valid = practiceUpdateSchema.shape.evidenceUrl.safeParse(url).success;
  const due = !progress?.nextDue || Date.parse(progress.nextDue) <= Date.now();
  return (
    <article className="interview-plan" id={id} tabIndex={-1} aria-labelledby={`${id}-description`}>
      <span className="badge">
        {t("Week {number}", { number: item.week })} ·{" "}
        {t("{minutes} minutes", { minutes: item.minutes })}
      </span>
      {item.studyMinutes && course && (
        <p className="muted">
          {t("Study {study} min · Practice {practice} min", {
            study: item.studyMinutes,
            practice: item.minutes - item.studyMinutes,
          })}{" "}
          <a href={course.url} target="_blank" rel="noreferrer">
            {course.title}
          </a>
        </p>
      )}
      <p id={`${id}-description`}>{item.practice}</p>
      <label>
        {t("Private evidence link (optional)")}
        <input
          type="url"
          maxLength={2000}
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="https://"
        />
      </label>
      {!valid && <p role="alert">{t("Use an HTTPS link without embedded credentials.")}</p>}
      <div className="interview-actions">
        <button
          className="button secondary"
          disabled={busy || !valid || url === (progress?.evidenceUrl ?? "")}
          onClick={() => onSave(url, false)}
        >
          {t("Save evidence link")}
        </button>
        <button
          className="button secondary"
          disabled={busy || !valid || !due}
          onClick={() => onSave(url, true)}
        >
          {t("Mark practice reviewed")}
        </button>
      </div>
      {(course || portfolioHref || onRetake) && (
        <div className="interview-actions">
          {course && (
            <Link
              className="button secondary"
              href={publicCoursePracticeHref(course)}
              prefetch={false}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("Practice with this course")}
              <span className="sr-only"> · {t("Opens in a new tab")}</span>
            </Link>
          )}
          {portfolioHref && (
            <Link className="button secondary" href={portfolioHref}>
              {t("Draft a portfolio reference")}
            </Link>
          )}
          {onRetake && (
            <button type="button" className="button secondary" disabled={busy} onClick={onRetake}>
              {t("Retake starting with this skill")}
            </button>
          )}
        </div>
      )}
      {progress?.reviews ? (
        <p className="muted">
          {t("Practice reviews: {count}", { count: progress.reviews })} ·{" "}
          {t("Next review: {date}", { date: fmt.date(progress.nextDue!) })}
        </p>
      ) : null}
    </article>
  );
}
