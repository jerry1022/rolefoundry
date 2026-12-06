import { reminderCalendar } from "./calendar";
import type { Application } from "./model";
export type AgendaItem = {
  id: string;
  applicationId: string;
  title: string;
  detail: string;
  due: string | null;
  href: string;
  kind: "followup" | "source" | "change" | "employer";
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
          applicationId: a.id,
          title: f.title,
          detail: `${a.company} · ${a.title}`,
          due: f.dueAt,
          href: `/applications/?application=${a.id}&followup=${f.id}`,
          kind: "followup" as const,
        })),
      ...(a.targetKind !== "external" &&
      (!a.available || a.sources.some((s) => !s.available || s.freshness === "closed"))
        ? [
            {
              id: `source:${a.id}:${a.jobVersionId}`,
              applicationId: a.id,
              title: a.title,
              detail: a.company,
              due: null,
              href: `/applications/?application=${a.id}`,
              kind: "source" as const,
            },
          ]
        : []),
      ...(a.targetKind === "catalog" &&
      a.available &&
      a.stage !== "Closed" &&
      a.sources.some((source) => source.employerCheck?.status === "not-listed")
        ? [
            {
              id: `employer:${a.id}:${a.jobVersionId}`,
              applicationId: a.id,
              title: a.title,
              detail: a.company,
              due: null,
              href: `/applications/?application=${a.id}`,
              kind: "employer" as const,
            },
          ]
        : []),
      ...(a.jobId && changed.has(a.jobId)
        ? [
            {
              id: `change:${a.id}:${a.jobVersionId}`,
              applicationId: a.id,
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
/** The existing bulk export retains its explicit fifteen-minute calendar alarm. */
export function agendaCalendar(items: readonly AgendaItem[], now: string) {
  return reminderCalendar(
    items
      .filter((i) => i.due && Number.isFinite(Date.parse(i.due)))
      .map((i) => ({
        uid: `${i.id.startsWith("followup:") ? i.id.split(":").slice(0, 2).join(":") : i.id}@rolefoundry`,
        stamp: now,
        dueAt: i.due!,
        title: i.title,
        description: i.detail,
        alarm: true,
      })),
  );
}
