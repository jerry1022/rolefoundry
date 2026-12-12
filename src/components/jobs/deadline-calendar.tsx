"use client";

import { useId, useMemo, useState } from "react";
import { downloadFile } from "@/lib/download-file";
import { msg, useI18n } from "@/lib/i18n";
import { reminderCalendar } from "@/modules/applications/calendar";
import { deadlineInstant } from "@/modules/applications/deadline";
import { publicPracticeUrl } from "./practice-calendar";

const common = [
  "UTC",
  "Asia/Taipei",
  "Asia/Tokyo",
  "Asia/Singapore",
  "Asia/Seoul",
  "Asia/Shanghai",
  "Asia/Hong_Kong",
  "America/Los_Angeles",
  "America/New_York",
  "Europe/London",
  "Europe/Paris",
  "Australia/Sydney",
];
const alerts = [
  [2880, msg("48 hours before")],
  [1440, msg("24 hours before")],
  [60, msg("1 hour before")],
  [0, msg("No alert")],
] as const;

export default function DeadlineCalendar({
  posting,
}: {
  posting?: { company: string; href: string };
}) {
  const { t, locale } = useI18n();
  const hint = useId();
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const wall = date && time ? date + "T" + time : "";
  const [zone, setZone] = useState("");
  const [lead, setLead] = useState(1440);
  const [error, setError] = useState("");
  const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const zones = useMemo(
    () => Array.from(new Set([local, ...common, ...(Intl.supportedValuesOf?.("timeZone") ?? [])])),
    [local],
  );
  const dueAt = useMemo(() => deadlineInstant(wall, zone), [wall, zone]);
  const due = dueAt ? Date.parse(dueAt) : null;
  const preview = new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
  const title = t("Application deadline");
  function download() {
    const now = new Date();
    if (!dueAt || due === null || due <= now.getTime()) {
      setError(
        msg(
          "Check the time zone and enter a unique future time. Clock changes can skip or repeat an hour.",
        ),
      );
      return;
    }
    if (lead && due - lead * 60000 <= now.getTime()) {
      setError(msg("That alert time has passed. Choose a shorter lead time or no alert."));
      return;
    }
    const description = t("Check the employer’s posting for the exact cutoff and eligibility.");
    const file = reminderCalendar([
      {
        uid: `deadline:${posting?.href ?? crypto.randomUUID()}:${due}@rolefoundry`,
        title: posting ? title + " · " + posting.company : title,
        description: posting ? description + "\n" + publicPracticeUrl(posting.href) : description,
        stamp: now.toISOString(),
        dueAt,
        alarmMinutesBefore: lead || undefined,
      },
    ]);
    setError("");
    downloadFile("rolefoundry-deadline.ics", file, "text/calendar;charset=utf-8");
  }
  return (
    <div className="deadline-calendar" role="group" aria-label={title}>
      <p id={hint}>
        {t(
          "Check which deadline applies to you. Enter the date, time and time zone shown by the employer.",
        )}
      </p>
      <div className="deadline-fields">
        <label>
          {t("Deadline date")}
          <input
            type="date"
            className="text-input"
            max="2100-12-31"
            aria-describedby={hint}
            value={date}
            onChange={(event) => {
              setDate(event.currentTarget.value);
              setError("");
            }}
          />
        </label>
        <label>
          {t("Deadline time")}
          <input
            type="time"
            className="text-input"
            aria-describedby={hint}
            value={time}
            onChange={(event) => {
              setTime(event.currentTarget.value);
              setError("");
            }}
          />
        </label>
      </div>
      <label>
        {t("Posting time zone")}
        <select
          className="text-input"
          value={zone}
          onChange={(event) => {
            setZone(event.currentTarget.value);
            setError("");
          }}
        >
          <option value="">{t("Select a time zone")}</option>
          {zones.map((value) => (
            <option key={value} value={value}>
              {value === local ? t("My time zone · {zone}", { zone: value }) : value}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("Calendar alert")}
        <select
          className="text-input"
          value={lead}
          onChange={(event) => {
            setLead(Number(event.currentTarget.value));
            setError("");
          }}
        >
          {alerts.map(([value, label]) => (
            <option value={value} key={value}>
              {t(label)}
            </option>
          ))}
        </select>
      </label>
      <div role="status">
        {due !== null && (
          <>
            <p>{t("Your local deadline · {date}", { date: preview.format(due) })}</p>
            {lead > 0 && (
              <p>{t("Your local alert · {date}", { date: preview.format(due - lead * 60000) })}</p>
            )}
          </>
        )}
      </div>
      {error && <p role="alert">{t(error)}</p>}
      <button type="button" className="button secondary" onClick={download}>
        {t("Download deadline (ICS)")}
      </button>
      <small className="muted">
        {posting
          ? t("Includes the employer and a public requirement link.")
          : t("Your pasted text is excluded from the calendar file.")}{" "}
        {t("Import the file and confirm alerts in your calendar. No email is sent.")}
      </small>
    </div>
  );
}
