import type { Application } from "./model";
/** An older read cannot replace a mutation result or restore a locally removed record. */
export function mergeApplication(current: Application | null, incoming: Application) {
  return current?.id === incoming.id && current.revision > incoming.revision ? current : incoming;
}
export function mergeApplications(
  current: Application[],
  incoming: Application[],
  deleted: ReadonlySet<string>,
) {
  const records = new Map(
    current.filter((item) => !deleted.has(item.id)).map((item) => [item.id, item]),
  );
  for (const item of incoming)
    if (!deleted.has(item.id))
      records.set(item.id, mergeApplication(records.get(item.id) ?? null, item));
  return [...records.values()];
}
export function nextOpenFollowUp(followUps: Application["followUps"]) {
  return followUps
    .filter((item) => !item.completed)
    .sort(
      (first, second) =>
        Date.parse(first.dueAt) - Date.parse(second.dueAt) || first.id.localeCompare(second.id),
    )[0];
}
export function followUpAnchor(id: string) {
  return `application-follow-up-${id}`;
}
export function localDateInput(iso: string) {
  const value = new Date(iso),
    offset = value.getTimezoneOffset() * 60000;
  return new Date(value.getTime() - offset).toISOString().slice(0, 16);
}
export function localInputToUtc(value: string) {
  const date = new Date(value);
  if (!value || !Number.isFinite(date.getTime())) return null;
  // Reject nonexistent local times normalized by Date (for example DST spring-forward).
  return localDateInput(date.toISOString()) === value ? date.toISOString() : null;
}

export function interviewPreparationInput(start: string, leadMinutes: number, now = Date.now()) {
  const interview = localInputToUtc(start);
  if (!interview || !Number.isSafeInteger(leadMinutes) || leadMinutes <= 0) return null;
  const due = Date.parse(interview) - leadMinutes * 60_000;
  if (!Number.isFinite(due) || due <= now) return null;
  const date = new Date(due);
  if (!(date.getUTCFullYear() >= 2000 && date.getUTCFullYear() <= 2100)) return null;
  const utc = date.toISOString();
  const local = localDateInput(utc);
  // A clock change can make the calculated local time refer to two instants.
  return local <= "2100-12-31T23:59" && localInputToUtc(local) === utc ? local : null;
}

export const applicationStudyId = "application-study";
export const applicationWorkSampleId = "application-work-sample";

export function hasTrackedRoleStudy(record: Application) {
  return (
    record.targetKind === "catalog" &&
    record.available &&
    record.stage !== "Closed" &&
    record.sources.some((source) => !source.isDemo && source.available)
  );
}

/** The owner can reuse a catalog snapshot even after the listing or application closes. */
export function canPracticeWithSavedRole(record: Application) {
  return record.targetKind === "catalog" || record.stage !== "Closed";
}
