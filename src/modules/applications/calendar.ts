import { z } from "zod";
import type { Application } from "./model";
const timestamp = (value: string) => {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw Error("Invalid reminder date");
  return date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
};
const text = (value: string) =>
  value
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
/** Fold at 75 UTF-8 octets, including the continuation space; never split a code point. */
function fold(line: string) {
  let output = "",
    width = 0;
  const encoder = new TextEncoder();
  for (const character of line) {
    const size = encoder.encode(character).length;
    if (width + size > 75) {
      output += "\r\n ";
      width = 1;
    }
    output += character;
    width += size;
  }
  return output;
}
export interface CalendarReminder {
  uid: string;
  title: string;
  description: string;
  dueAt: string;
  stamp: string;
  updatedAt?: string;
  revision?: number;
  alarm?: boolean;
  alarmMinutesBefore?: number;
  durationMinutes?: number;
}
/** Shared by the existing agenda export and the selected follow-up download. */
export function reminderCalendar(items: readonly CalendarReminder[]) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//RoleFoundry//Career reminders//EN",
    "CALSCALE:GREGORIAN",
  ];
  for (const item of items) {
    lines.push("BEGIN:VEVENT", `UID:${text(item.uid)}`, `DTSTAMP:${timestamp(item.stamp)}`);
    if (item.updatedAt) lines.push(`LAST-MODIFIED:${timestamp(item.updatedAt)}`);
    if (item.revision !== undefined) {
      if (!Number.isSafeInteger(item.revision) || item.revision < 1)
        throw Error("Invalid revision");
      lines.push(`SEQUENCE:${item.revision}`);
    }
    lines.push(`DTSTART:${timestamp(item.dueAt)}`);
    if (item.durationMinutes !== undefined) {
      if (!Number.isSafeInteger(item.durationMinutes) || item.durationMinutes < 1)
        throw Error("Invalid event duration");
      lines.push(`DURATION:PT${item.durationMinutes}M`);
    }
    lines.push(
      `SUMMARY:${text(item.title)}`,
      `DESCRIPTION:${text(item.description)}`,
      "CLASS:PRIVATE",
      "TRANSP:TRANSPARENT",
    );
    const lead = item.alarmMinutesBefore ?? (item.alarm ? 15 : undefined);
    if (lead !== undefined) {
      if (!Number.isSafeInteger(lead) || lead < 1) throw Error("Invalid reminder lead time");
      lines.push(
        "BEGIN:VALARM",
        `TRIGGER:-PT${lead}M`,
        "ACTION:DISPLAY",
        `DESCRIPTION:${text(item.title)}`,
        "END:VALARM",
      );
    }
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
export function followUpCalendar(
  record: Pick<Application, "revision" | "title" | "company" | "followUps" | "updatedAt">,
  followUpId: string,
  description: string,
) {
  const item = record.followUps.find((x) => x.id === followUpId);
  if (!item || item.completed) throw Error("An open reminder is required");
  z.uuid().parse(item.id);
  // Preserve the UID used by the existing workspace agenda, so both entry points agree.
  return reminderCalendar([
    {
      uid: `followup:${item.id}@rolefoundry`,
      title: item.title,
      description: description + "\n" + record.company + " — " + record.title,
      dueAt: item.dueAt,
      stamp: record.updatedAt,
      updatedAt: record.updatedAt,
      revision: record.revision,
    },
  ]);
}
