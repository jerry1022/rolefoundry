"use client";

import { useState } from "react";
import { useI18n, useLocaleChange } from "@/lib/i18n";
import { downloadFile } from "@/lib/download-file";
import { deadlineInstant } from "@/modules/applications/deadline";
import {
  calendarLesson,
  practiceCalendarFile,
  previewPracticeCalendar,
  suggestedPracticeTimes,
  type PracticeChoice,
} from "@/modules/interview/practice-calendar";
import type { InterviewReport } from "@/modules/interview/model";
import styles from "./plan-calendar.module.css";

export function InterviewPlanCalendar({
  report,
  busy,
  withSavedReport,
}: {
  report: InterviewReport;
  busy: boolean;
  withSavedReport: (save: (current: InterviewReport) => void) => void;
}) {
  const { t, locale } = useI18n();
  const { loading } = useLocaleChange();
  const [choices, setChoices] = useState<PracticeChoice[]>([]);
  const [includeLessons, setIncludeLessons] = useState(false);
  const [changed, setChanged] = useState(false);
  const [now, setNow] = useState<Date>();
  if (!report.plan.length) return null;
  const preview = now && previewPracticeCalendar(report, choices, includeLessons, now);
  const lessons = report.plan.map((task) => calendarLesson(report, task));
  const format = new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
  const update = (i: number, patch: Partial<PracticeChoice>) => {
    setChoices(choices.map((choice, index) => (index === i ? { ...choice, ...patch } : choice)));
    setNow(new Date());
  };
  function download() {
    const stamp = new Date();
    setNow(stamp);
    if (previewPracticeCalendar(report, choices, includeLessons, stamp).issue) return;
    withSavedReport((current) => {
      const fresh = new Date();
      setNow(fresh);
      if (
        JSON.stringify(report.plan) !== JSON.stringify(current.plan) ||
        (includeLessons &&
          JSON.stringify(lessons) !==
            JSON.stringify(current.plan.map((task) => calendarLesson(current, task))))
      ) {
        setChanged(true);
        return;
      }
      const verified = previewPracticeCalendar(current, choices, includeLessons, fresh);
      if (verified.issue === null)
        downloadFile(
          "rolefoundry-practice-plan.ics",
          practiceCalendarFile(verified.slots, fresh, (number) => ({
            title: t("Practice task {number}", { number }),
            description: t("Open your practice report and work on task {number}.", { number }),
          })),
          "text/calendar;charset=utf-8",
        );
    });
  }

  return (
    <details
      className={styles.calendar}
      onToggle={(event) => {
        if (event.currentTarget.open) {
          const stamp = new Date();
          setNow(stamp);
          if (!choices.length) setChoices(suggestedPracticeTimes(report.plan, stamp));
        }
      }}
    >
      <summary>{t("Schedule practice in my calendar")}</summary>
      {preview && (
        <fieldset disabled={busy || changed}>
          <legend>{t("Choose tasks and edit the suggested local times.")}</legend>
          <p className="muted">
            {t(
              "The file includes task numbers, times and durations. Answers, feedback and personal links stay out of it.",
            )}
          </p>
          {choices.map(({ selected, local }, i) => {
            const task = report.plan[i];
            const [day, time] = local.split("T");
            const name = t("Practice task {number}", { number: i + 1 });
            const start = deadlineInstant(local, format.resolvedOptions().timeZone);
            return (
              <div key={i} className={styles.slot}>
                <label>
                  <input
                    type="checkbox"
                    checked={selected}
                    onChange={(event) => update(i, { selected: event.target.checked })}
                  />
                  {name}
                </label>
                <span>
                  {t("Week {number}", { number: task.week })} ·{" "}
                  {t("{minutes} minutes", { minutes: task.minutes })}
                </span>
                <p>{task.practice}</p>
                {selected && (
                  <>
                    <div className={styles.when}>
                      <input
                        className="text-input"
                        type="date"
                        value={day}
                        max="2100-12-31"
                        aria-label={t("Date for task {number}", { number: i + 1 })}
                        aria-invalid={preview.issue !== null && preview.index === i}
                        onChange={(event) =>
                          update(i, { local: event.currentTarget.value + "T" + time })
                        }
                      />
                      <input
                        className="text-input"
                        type="time"
                        value={time}
                        aria-label={t("Start time for task {number}", { number: i + 1 })}
                        aria-invalid={preview.issue !== null && preview.index === i}
                        onChange={(event) =>
                          update(i, { local: day + "T" + event.currentTarget.value })
                        }
                      />
                    </div>
                    {start && <time dateTime={start}>{format.format(new Date(start))}</time>}
                    {includeLessons && lessons[i] && (
                      <p>
                        {lessons[i].title} · {lessons[i].url}
                      </p>
                    )}
                  </>
                )}
              </div>
            );
          })}
          {lessons.some(Boolean) && (
            <label>
              <input
                type="checkbox"
                checked={includeLessons}
                onChange={(event) => setIncludeLessons(event.target.checked)}
              />
              {t("Include verified DeepLearning.AI lesson titles and course links when available")}
            </label>
          )}
          <div aria-live="polite">
            {changed
              ? t("The saved plan changed. Reload the report and review the times again.")
              : preview.issue === null
                ? t("{count} selected · {minutes} minutes", {
                    count: preview.slots.length,
                    minutes: preview.slots.reduce((total, slot) => total + slot.minutes, 0),
                  })
                : preview.issue === "empty"
                  ? t("Select at least one practice task.")
                  : preview.issue === "invalid"
                    ? t("Choose a valid future time for practice.")
                    : t("Two practice sessions overlap. Adjust the times or uncheck a task.")}
          </div>
          <button
            className="button secondary"
            type="button"
            disabled={preview.issue !== null || !!loading}
            onClick={download}
          >
            {t("Download practice plan (ICS)")}
          </button>
          <p className="muted">
            {t("Import once in your calendar app. This file does not sync with future changes.")}
          </p>
        </fieldset>
      )}
    </details>
  );
}
