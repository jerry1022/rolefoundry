import { expect, test } from "vitest";
import { agendaCalendar } from "../../src/modules/applications/agenda";
import { followUpCalendar, reminderCalendar } from "../../src/modules/applications/calendar";
const id = "00000000-0000-4000-8000-000000000001";
const record = {
  id,
  revision: 3,
  title: "AI engineer",
  company: "Example",
  updatedAt: "2026-12-02T12:00:00Z",
  followUps: [
    {
      id,
      title: "跟進職缺🙂".repeat(30) + "\r\nBEGIN:VEVENT",
      dueAt: "2026-12-10T09:30:00+08:00",
      createdAt: "2026-12-01T00:00:00Z",
      completed: false,
    },
  ],
};
test("calendar preserves the exact due instant and protects user text from event injection", () => {
  const output = followUpCalendar(record, id, "Personal reminder"),
    unfolded = output.replace(/\r\n /g, "");
  expect(unfolded).toContain("DTSTART:20261210T013000Z\r\n");
  expect(unfolded.match(/^BEGIN:VEVENT$/gm)).toHaveLength(1);
  expect(unfolded).toContain("\\nBEGIN:VEVENT");
  expect(unfolded).toContain("CLASS:PRIVATE\r\nTRANSP:TRANSPARENT");
  expect(unfolded).not.toMatch(/^ATTENDEE|^ORGANIZER|^VALARM|^METHOD|^DTEND/gm);
  for (const line of output.split("\r\n"))
    expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  expect(unfolded).toContain(record.followUps[0].title.replace("\r\n", "\\n"));
});
test("calendar exports only the selected open reminder, without private application metadata", () => {
  const other = {
    ...record,
    note: "NEVER_EXPORT_NOTES",
    confirmationReference: "PRIVATE_REFERENCE",
    ownerId: id,
    resume: { filename: "PRIVATE_RESUME" },
  };
  const output = followUpCalendar(other, id, "Personal reminder");
  expect(output).not.toMatch(/NEVER_EXPORT_NOTES|PRIVATE_REFERENCE|PRIVATE_RESUME/);
  expect(() => followUpCalendar(record, crypto.randomUUID(), "Reminder")).toThrow();
  expect(() =>
    followUpCalendar(
      { ...record, followUps: [{ ...record.followUps[0], completed: true }] },
      id,
      "Reminder",
    ),
  ).toThrow();
  expect(followUpCalendar(record, id, "Reminder")).toContain(`UID:followup:${id}@rolefoundry`);
  expect(followUpCalendar({ ...record, revision: 4 }, id, "Reminder")).toContain("SEQUENCE:4");
});

test("single and bulk exports retain the same follow-up UID", () => {
  const single = followUpCalendar(record, id, "Reminder");
  const bulk = agendaCalendar(
    [
      {
        id: `followup:${id}:${record.followUps[0].dueAt}`,
        applicationId: record.id,
        title: "Reminder",
        detail: "Role",
        due: record.followUps[0].dueAt,
        href: "/applications/",
        kind: "followup",
      },
    ],
    record.updatedAt,
  );
  expect(single.match(/^UID:(.*)$/m)?.[1]).toBe(bulk.match(/^UID:(.*)$/m)?.[1]);
  expect(bulk).toContain("BEGIN:VALARM");
});

test("optional practice durations are positive whole minutes and ordinary reminders stay unchanged", () => {
  const reminder = {
    uid: "practice@rolefoundry",
    dueAt: record.followUps[0].dueAt,
    stamp: record.updatedAt,
    title: "Practice",
    description: "Exercise",
  };
  expect(reminderCalendar([reminder])).not.toContain("DURATION:");
  expect(reminderCalendar([{ ...reminder, durationMinutes: 25 }])).toContain("DURATION:PT25M\r\n");
  for (const durationMinutes of [0, -10, 1.25, Infinity, NaN]) {
    expect(() => reminderCalendar([{ ...reminder, durationMinutes }])).toThrow();
  }
});
