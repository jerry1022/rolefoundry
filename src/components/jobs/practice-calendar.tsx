"use client";

import { useId, useState } from "react";
import { downloadFile } from "@/lib/download-file";
import { useI18n } from "@/lib/i18n";
import { reminderCalendar } from "@/modules/applications/calendar";
import { localInputToUtc } from "@/modules/applications/record-state";

export function publicPracticeUrl(href: string) {
  return new URL((process.env.NEXT_PUBLIC_BASE_PATH || "") + href, window.location.origin).href;
}

export function PracticeCalendar({
  exercise,
  requirement,
}: {
  exercise: string;
  requirement: string;
}) {
  const { t, locale } = useI18n();
  const hintId = useId();
  const [start, setStart] = useState("");
  const [invalid, setInvalid] = useState(false);
  const duration = 25;
  const dueAt = localInputToUtc(start);
  const title = t("Practice session");
  const time =
    dueAt &&
    new Intl.DateTimeFormat(locale, {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    }).format(new Date(dueAt));

  function download() {
    const now = new Date();
    if (!dueAt || start > "2100-12-31T23:59" || Date.parse(dueAt) <= now.getTime()) {
      setInvalid(true);
      return;
    }
    const file = reminderCalendar([
      {
        uid: `practice:${requirement}:${Date.parse(dueAt)}@rolefoundry`,
        title,
        description: [
          t("Try a small task, record a result and explain one limitation."),
          publicPracticeUrl(exercise),
          publicPracticeUrl(requirement),
        ].join("\n"),
        stamp: now.toISOString(),
        dueAt,
        durationMinutes: duration,
      },
    ]);
    downloadFile("rolefoundry-practice.ics", file, "text/calendar;charset=utf-8");
  }

  return (
    <div className="role-practice-calendar">
      <label>
        {t("Schedule {minutes} minutes of practice (local time)", { minutes: duration })}
        <input
          className="text-input"
          type="datetime-local"
          max="2100-12-31T23:59"
          aria-describedby={hintId}
          aria-invalid={invalid}
          value={start}
          onChange={(event) => {
            setStart(event.currentTarget.value);
            setInvalid(false);
          }}
        />
      </label>
      <p className="muted" id={hintId}>
        {t(
          "Import the file into your calendar to return to this exercise. It includes the two public links only.",
        )}
      </p>
      {start && (
        <>
          {invalid ? (
            <p role="alert">{t("Choose a valid future time for practice.")}</p>
          ) : (
            time && <p>{time}</p>
          )}
          <button type="button" className="button secondary" onClick={download}>
            {t("Download practice session (ICS)")}
          </button>
        </>
      )}
    </div>
  );
}
