import type { Application } from "./model";
export type AgendaItem = {
  id: string;
  title: string;
  detail: string;
  due: string | null;
  href: string;
  kind: "followup" | "source" | "change";
};
/** Derive reminders from stored facts. No inferred application deadlines. */
export function applicationAgenda(
  applications: readonly Application[],
  changed: ReadonlySet<string> = new Set(),
): AgendaItem[] {
  return applications
    .flatMap((a): AgendaItem[] => [
      ...a.followUps
        .filter((f) => !f.completed)
        .map((f) => ({
          id: `followup:${f.id}:${f.dueAt}`,
          title: f.title,
          detail: `${a.company} · ${a.title}`,
          due: f.dueAt,
          href: "/applications/",
          kind: "followup" as const,
        })),
      ...(!a.available || a.sources.some((s) => !s.available || s.freshness === "closed")
        ? [
            {
              id: `source:${a.id}:${a.jobVersionId}`,
              title: a.title,
              detail: a.company,
              due: null,
              href: "/applications/",
              kind: "source" as const,
            },
          ]
        : []),
      ...(changed.has(a.jobId)
        ? [
            {
              id: `change:${a.id}:${a.jobVersionId}`,
              title: a.title,
              detail: a.company,
              due: null,
              href: "/jobs/",
              kind: "change" as const,
            },
          ]
        : []),
    ])
    .sort(
      (a, b) =>
        (a.due ? Date.parse(a.due) : Infinity) - (b.due ? Date.parse(b.due) : Infinity) ||
        a.id.localeCompare(b.id),
    );
}
const escape = (s: string) =>
  s
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
const stamp = (s: string) =>
  new Date(s)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
function fold(line: string) {
  const lines: string[] = [];
  let current = "";
  for (const char of line) {
    if (new TextEncoder().encode(current + char).length > 75) {
      lines.push(current);
      current = " ";
    }
    current += char;
  }
  return [...lines, current].join("\r\n");
}
export function agendaCalendar(items: readonly AgendaItem[], now: string) {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//RoleFoundry//Career reminders//EN",
    "CALSCALE:GREGORIAN",
    ...items
      .filter((i) => i.due && Number.isFinite(Date.parse(i.due)))
      .flatMap((i) => [
        "BEGIN:VEVENT",
        `UID:${escape(i.id.startsWith("followup:") ? i.id.split(":").slice(0, 2).join(":") : i.id)}@rolefoundry`,
        `DTSTAMP:${stamp(now)}`,
        `DTSTART:${stamp(i.due!)}`,
        `SUMMARY:${escape(i.title)}`,
        `DESCRIPTION:${escape(i.detail)}`,
        "BEGIN:VALARM",
        "TRIGGER:-PT15M",
        "ACTION:DISPLAY",
        `DESCRIPTION:${escape(i.title)}`,
        "END:VALARM",
        "END:VEVENT",
      ]),
    "END:VCALENDAR",
    "",
  ]
    .map(fold)
    .join("\r\n");
}
