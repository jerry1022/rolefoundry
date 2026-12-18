"use client";

import { useState } from "react";
import { downloadFile } from "@/lib/download-file";
import { useI18n } from "@/lib/i18n";
import { followUpDates, followUpDatesCalendar } from "@/modules/applications/follow-up-dates";
import { browserRolesAnchor, type BrowserRole } from "./browser-roles";
import { publicPracticeUrl } from "./practice-calendar";
import styles from "./browser-role-list.module.css";

export function BrowserFollowUpCalendar({ roles, today }: { roles: BrowserRole[]; today: string }) {
  const { t, fmt } = useI18n();
  const [time, setTime] = useState("");
  const [excluded, setExcluded] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  const days = roles.flatMap(({ progress }) =>
    progress?.followUp && progress.followUp >= today && progress.stage !== "Closed"
      ? [progress.followUp]
      : [],
  );
  if (!days.length) return null;
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const rows = followUpDates(days, time, zone, Date.now());
  const included = rows.filter((row) => !excluded.includes(row.day));
  const ready = included.length > 0 && included.every((row) => row.status === "ready");
  function download() {
    const file = followUpDatesCalendar(
      included.map((row) => row.day),
      time,
      zone,
      Date.now(),
      t("RoleFoundry reminder"),
      publicPracticeUrl("/jobs/#" + browserRolesAnchor),
    );
    setFailed(!file);
    if (file) downloadFile("rolefoundry-follow-ups.ics", file, "text/calendar;charset=utf-8");
  }
  return (
    <details className={styles.progress}>
      <summary>{t("Add follow-ups to my calendar")}</summary>
      <div className={styles.calendar}>
        <p>
          {t(
            "Use one time for all selected dates. One event per day with a 15-minute alert. Overdue dates are excluded.",
          )}
        </p>
        <label>
          {t("Reminder time · {zone}", { zone })}
          <input
            type="time"
            value={time}
            onChange={(e) => {
              setTime(e.target.value);
              setFailed(false);
            }}
          />
        </label>
        <fieldset>
          <legend>{t("Follow-up dates")}</legend>
          {rows.map(({ day, status }) => (
            <label key={day}>
              <input
                type="checkbox"
                checked={!excluded.includes(day)}
                onChange={(e) => {
                  const include = e.target.checked;
                  setExcluded((prev) => (include ? prev.filter((d) => d !== day) : [...prev, day]));
                  setFailed(false);
                }}
              />
              <span>
                {fmt.date(day)}
                {time && status === "late" && " · " + t("Alert time has passed")}
                {time &&
                  status === "invalid" &&
                  " · " + t("Choose another time or deselect this date.")}
              </span>
            </label>
          ))}
        </fieldset>
        <p>
          {t(
            "The file contains a generic reminder and a link back to this browser list. It omits job details. Import it once. Changes here do not update your calendar.",
          )}
        </p>
        <button type="button" className="button secondary" disabled={!ready} onClick={download}>
          {t("Download follow-ups (.ics)")}
        </button>
        {failed && <p role="alert">{t("Choose another time or deselect this date.")}</p>}
      </div>
    </details>
  );
}
