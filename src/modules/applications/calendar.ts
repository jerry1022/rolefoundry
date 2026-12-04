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
export function followUpCalendar(
  record: Pick<Application, "id" | "revision" | "title" | "company" | "followUps" | "updatedAt">,
  followUpId: string,
  description: string,
) {
  const item = record.followUps.find((x) => x.id === followUpId);
  if (!item || item.completed) throw Error("An open reminder is required");
  z.uuid().parse(item.id);
  if (!Number.isSafeInteger(record.revision) || record.revision < 1)
    throw Error("Invalid revision");
  // An instantaneous, transparent reminder: no meeting duration, attendees, invite or auto-alarm.
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//RoleFoundry//Private Follow-up Reminder//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${item.id}@rolefoundry.vercel.app`,
    `DTSTAMP:${timestamp(item.createdAt)}`,
    `LAST-MODIFIED:${timestamp(record.updatedAt)}`,
    `SEQUENCE:${record.revision}`,
    `DTSTART:${timestamp(item.dueAt)}`,
    `SUMMARY:${text(item.title)}`,
    `DESCRIPTION:${text(description + "\n" + record.company + " — " + record.title)}`,
    "CLASS:PRIVATE",
    "TRANSP:TRANSPARENT",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}
