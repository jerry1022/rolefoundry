import { expect, test } from "vitest";
import { deadlineInstant } from "../../src/modules/applications/deadline";
import { reminderCalendar } from "../../src/modules/applications/calendar";

test("uses the selected posting zone even across midnight and fractional offsets", () => {
  const input = "2027-05-21T00:15";
  expect(deadlineInstant(input, "Asia/Tokyo")).toBe("2027-05-20T15:15:00.000Z");
  expect(deadlineInstant(input, "Asia/Taipei")).toBe("2027-05-20T16:15:00.000Z");
  expect(deadlineInstant(input, "Asia/Kathmandu")).toBe("2027-05-20T18:30:00.000Z");
  expect(deadlineInstant(input, "UTC")).toBe("2027-05-21T00:15:00.000Z");
  expect(deadlineInstant(input, "America/Los_Angeles")).toBe("2027-05-21T07:15:00.000Z");
});

test("rejects missing, ambiguous or nonexistent deadline times", () => {
  for (const value of [
    "",
    "2027-02-29T10:00",
    "2027-06-01T24:00",
    "2101-01-01T12:00",
    "2027-03-14T02:15",
    "2027-11-07T01:15",
  ]) {
    expect(deadlineInstant(value, "America/New_York")).toBeNull();
  }
  expect(deadlineInstant("2027-11-07T02:15", "America/New_York")).toBe("2027-11-07T07:15:00.000Z");
  expect(deadlineInstant("2027-11-07T02:15", "Invalid/Zone")).toBeNull();
  expect(deadlineInstant("2027-11-07T02:15", "")).toBeNull();
});

test("offers an exact, optional calendar warning without changing the existing 15 minute alarms", () => {
  const event = {
    uid: "example",
    title: "Deadline",
    description: "Check posting",
    dueAt: "2027-05-20T15:15Z",
    stamp: "2027-04-30T00:00Z",
  };
  expect(reminderCalendar([event])).not.toContain("VALARM");
  expect(reminderCalendar([{ ...event, alarm: true }])).toContain("TRIGGER:-PT15M");
  const file = reminderCalendar([{ ...event, alarmMinutesBefore: 1440 }]);
  expect(file).toContain("DTSTART:20270520T151500Z");
  expect(file).toContain("TRIGGER:-PT1440M");
  for (const alarmMinutesBefore of [0, -1, 1.2, NaN, Infinity])
    expect(() => reminderCalendar([{ ...event, alarmMinutesBefore }])).toThrow();
});
