import { deadlineInstant } from "./deadline";
import { reminderCalendar } from "./calendar";

// One calendar event per local day. The exporter never receives a job, company or account.
export function followUpDates(dates: readonly string[], time: string, zone: string, now: number) {
  return [...new Set(dates)].sort().map((day) => {
    const instant = deadlineInstant(day + "T" + time, zone);
    if (!instant) return { day, status: "invalid" as const };
    if (Date.parse(instant) - 15 * 60_000 <= now) return { day, status: "late" as const };
    return { day, status: "ready" as const, instant };
  });
}

export function followUpDatesCalendar(
  dates: readonly string[],
  time: string,
  zone: string,
  now: number,
  title: string,
  trackerUrl: string,
) {
  const rows = followUpDates(dates, time, zone, now);
  if (!rows.length || rows.some((row) => row.status !== "ready")) return null;
  return reminderCalendar(
    rows.flatMap((row) =>
      row.status === "ready"
        ? [
            {
              uid: "browser-review-" + row.day + "@rolefoundry",
              stamp: new Date(now).toISOString(),
              title,
              description: trackerUrl,
              dueAt: row.instant,
              alarmMinutesBefore: 15,
              durationMinutes: 15,
            },
          ]
        : [],
    ),
  );
}
