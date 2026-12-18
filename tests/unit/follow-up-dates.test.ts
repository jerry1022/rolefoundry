import { it, expect } from "vitest";
import {
  followUpDates,
  followUpDatesCalendar,
} from "../../src/modules/applications/follow-up-dates";

const now = Date.parse("2026-03-01T02:00:00Z");
const url = "https://rolefoundry.vercel.app/jobs/#browser-roles";
it("combines dates without shifting local days over a clock change", () => {
  const dates = ["2026-03-09", "2026-03-07", "2026-03-07"];
  const reminders = followUpDates(dates, "09:00", "America/New_York", now);
  expect(reminders.map((r) => r.instant)).toEqual([
    "2026-03-07T14:00:00.000Z",
    "2026-03-09T13:00:00.000Z",
  ]);
  const file = followUpDatesCalendar(
    dates,
    "09:00",
    "America/New_York",
    now,
    "RoleFoundry 提醒",
    url,
  )!;
  expect(file.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  expect(file.match(/TRIGGER:-PT15M/g)).toHaveLength(2);
  expect(file).toContain("SUMMARY:RoleFoundry 提醒");
  expect(file).toContain("DESCRIPTION:" + url);
  expect(file).toContain("CLASS:PRIVATE");
});
it("refuses an incomplete export when one wall time is ambiguous, skipped or too late", () => {
  for (const [day, time] of [
    ["2026-03-08", "02:15"],
    ["2026-11-01", "01:45"],
    ["2026-02-30", "10:00"],
  ]) {
    expect(
      followUpDatesCalendar(["2026-03-05", day], time, "America/New_York", now, "reminder", url),
    ).toBeNull();
  }
  expect(followUpDatesCalendar([], "10:00", "Asia/Taipei", now, "reminder", url)).toBeNull();
  expect(followUpDates(["2026-03-01"], "10:15", "Asia/Taipei", now)[0].status).toBe("late");
  expect(followUpDates(["2026-03-01"], "10:16", "Asia/Taipei", now)[0].status).toBe("ready");
});
