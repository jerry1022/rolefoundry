import { expect, it } from "vitest";
import {
  calendarLesson,
  practiceCalendarFile,
  previewPracticeCalendar,
  suggestedPracticeTimes,
} from "../../src/modules/interview/practice-calendar";
import { offlineLessonReportFixture } from "../support/offline-report";

const now = new Date("2026-01-01T00:00Z");
const label = (number: number) => ({ title: "Practice " + number, description: "Practice" });
const choose = (local: string) => ({ selected: true, local });

it("starts tomorrow and distributes tasks over two local weeks across a year boundary", () => {
  const task = offlineLessonReportFixture().report!.plan[0];
  const plan = [1, 2, 1, 1, 2, 2].map((week) => ({ ...task, week }));
  const first = new Date(2026, 11, 30, 23, 55);
  expect(suggestedPracticeTimes(plan, first)).toEqual(
    ["2026-12-31", "2027-01-07", "2027-01-02", "2027-01-04", "2027-01-09", "2027-01-11"].map(
      (day) => choose(day + "T19:00"),
    ),
  );
});

it("requires a future unambiguous time for every included task", () => {
  const report = offlineLessonReportFixture().report!;
  for (const time of [
    "",
    "2025-12-31T19:00",
    "2026-03-08T02:15",
    "2026-11-01T01:45",
    "2101-01-01T12:00",
  ])
    expect(
      previewPracticeCalendar(report, [choose(time)], false, now, "America/New_York").issue,
    ).toBe("invalid");
  expect(previewPracticeCalendar(report, [{ local: "", selected: false }], false, now).issue).toBe(
    "empty",
  );
  expect(previewPracticeCalendar(report, [], false, now).issue).toBe("invalid");
});

it("checks actual durations even when the second task is earlier and study is included", () => {
  const report = offlineLessonReportFixture().report!;
  report.plan.push({ ...report.plan[0], minutes: 45 });
  const preview = (time: string) =>
    previewPracticeCalendar(
      report,
      [choose(time), choose("2027-02-03T19:00")],
      false,
      now,
      "Asia/Taipei",
    );
  expect(preview("2027-02-03T19:44")).toEqual({ issue: "overlap", index: 0 });
  const valid = preview("2027-02-03T19:45");
  if (valid.issue !== null) throw Error(valid.issue);
  expect(valid.slots.map(({ number, minutes }) => [number, minutes])).toEqual([
    [2, 45],
    [1, 30],
  ]);
  const file = practiceCalendarFile(valid.slots, now, label);
  expect(file).toContain("DTSTART:20270203T110000Z");
  expect(file).toContain("DTSTART:20270203T114500Z");
  expect(file.match(/CLASS:PRIVATE/g)).toHaveLength(2);
  expect(new Set(file.match(/^UID:.*$/gm)).size).toBe(2);
  expect(file).not.toMatch(/https|deeplearning|Adding structure|VALARM|ATTENDEE|ORGANIZER/i);
});

it("includes only the matched public lesson by choice and ignores private strings and URL parameters", () => {
  const session = offlineLessonReportFixture();
  const report = session.report!;
  report.courses[0].url += "?email=private#secret";
  report.courses[0].title = "personal title";
  const choices = [choose("2027-05-03T09:10")];
  const preview = previewPracticeCalendar(report, choices, true, now);
  if (preview.issue !== null) throw Error(preview.issue);
  const file = practiceCalendarFile(preview.slots, now, label).replace(/\r\n /g, "");
  expect(file).toContain("Adding structure to your evaluations");
  expect(file).toContain("https://www.deeplearning.ai/courses/evaluating-ai-agents");
  expect(file).toContain("DURATION:PT30M");
  for (const value of [
    session.id,
    report.plan[0].practice,
    report.courses[0].title,
    "email=",
    "#secret",
    session.practice["0"].evidenceUrl,
  ])
    expect(file).not.toContain(value);
  for (const url of [
    "https://example.org/courses/evaluating-ai-agents",
    "https://www.deeplearning.ai/courses/other",
  ]) {
    report.courses[0].url = url;
    expect(calendarLesson(report, report.plan[0])).toBeUndefined();
  }
  report.courses = [];
  expect(previewPracticeCalendar(report, choices, true, now)).toEqual(
    previewPracticeCalendar(report, choices, false, now),
  );
});
