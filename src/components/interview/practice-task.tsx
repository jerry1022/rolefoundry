"use client";
import { useState } from "react";
import { useI18n } from "@/lib/i18n";
import {
  practiceUpdateSchema,
  type InterviewReport,
  type InterviewSession,
} from "@/modules/interview/model";
export function InterviewPracticeTask({
  item,
  progress,
  busy,
  onSave,
}: {
  item: InterviewReport["plan"][number];
  progress: InterviewSession["practice"][string] | undefined;
  busy: boolean;
  onSave: (evidenceUrl: string, reviewed: boolean) => void;
}) {
  const { t, fmt } = useI18n();
  const [url, setUrl] = useState(progress?.evidenceUrl ?? "");
  const valid = practiceUpdateSchema.shape.evidenceUrl.safeParse(url).success;
  const due = !progress?.nextDue || Date.parse(progress.nextDue) <= Date.now();
  return (
    <article className="interview-plan">
      <span className="badge">
        {t("Week {number}", { number: item.week })} ·{" "}
        {t("{minutes} minutes", { minutes: item.minutes })}
      </span>
      <p>{item.practice}</p>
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
      {progress?.reviews ? (
        <p className="muted">
          {t("Practice reviews: {count}", { count: progress.reviews })} ·{" "}
          {t("Next review: {date}", { date: fmt.date(progress.nextDue!) })}
        </p>
      ) : null}
    </article>
  );
}
