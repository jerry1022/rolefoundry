"use client";

import { useEffect, useState, type ReactNode } from "react";
import { downloadFile } from "@/lib/download-file";
import { useI18n } from "@/lib/i18n";
import { reminderCalendar } from "@/modules/applications/calendar";
import { utcWeekStart } from "@/modules/identity/core";

export function ReportAllowanceReset({
  exhaustedAt,
  children,
}: {
  exhaustedAt: number;
  children: ReactNode;
}) {
  const { locale, t } = useI18n();
  const reset = utcWeekStart(new Date(exhaustedAt));
  reset.setUTCDate(reset.getUTCDate() + 7);
  const resetTime = reset.getTime();
  const [passed, setPassed] = useState(() => Date.now() >= resetTime);

  useEffect(() => {
    const timer = window.setTimeout(() => setPassed(true), Math.max(0, resetTime - Date.now()));
    return () => window.clearTimeout(timer);
  }, [resetTime]);

  if (passed) {
    return (
      <p role="status">{t("A new allowance week has started. Try generating feedback again.")}</p>
    );
  }

  function downloadReminder() {
    if (Date.now() >= resetTime) {
      setPassed(true);
      return;
    }
    const dueAt = reset.toISOString();
    const file = reminderCalendar([
      {
        uid: `interview-allowance:${dueAt.slice(0, 10)}@rolefoundry`,
        title: t("Review your free interview report allowance"),
        description: t("Return to your saved interview transcript to try generating feedback."),
        dueAt,
        stamp: new Date(exhaustedAt).toISOString(),
        alarm: true,
      },
    ]);
    downloadFile("rolefoundry-interview-allowance.ics", file, "text/calendar;charset=utf-8");
  }

  const localizedReset = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(reset);

  return (
    <>
      {children}
      <p>{t("Next weekly reset: {date}", { date: localizedReset })}</p>
      <button type="button" className="button secondary" onClick={downloadReminder}>
        {t("Download calendar reminder")}
      </button>
    </>
  );
}
