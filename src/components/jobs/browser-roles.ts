"use client";
import { useMemo, useSyncExternalStore } from "react";
import { z } from "zod";
import type { Locale } from "@/lib/i18n";
import type { PublishedJob } from "@/modules/jobs/model";
import { stageSchema } from "../../modules/applications/model";

const key = "rolefoundry:browser-roles:v1";
const changed = "rolefoundry:browser-roles-changed";
export const browserRoleLimit = 12;
export const savedExamplesAnchor = "saved-role-examples";
export const browserRolesAnchor = "browser-roles";

// A new practice tab carries only its language in the fragment, never a role or draft.
export function browserListHash(locale?: Locale) {
  return "#" + browserRolesAnchor + (locale && locale !== "en" ? "/" + locale.toLowerCase() : "");
}

export function browserListEntry(hash: string): { locale?: Locale } | null {
  if (hash === browserListHash()) return {};
  for (const locale of ["zh-TW", "ja"] as const) {
    if (hash === browserListHash(locale)) return { locale };
  }
  return null;
}

const id = z.uuid().transform((value) => value.toLowerCase());
const day = z.iso.date().refine((value) => !value.startsWith("0000"));
export const browserProgressSchema = z
  .object({
    stage: stageSchema,
    applied: day.optional(),
    followUp: day.optional(),
  })
  .strict()
  .refine(
    ({ stage, applied, followUp }) =>
      !(stage === "Saved" && applied) &&
      !(stage === "Closed" && followUp) &&
      (!applied || !followUp || applied <= followUp),
  );
export type BrowserProgress = z.infer<typeof browserProgressSchema>;

// Dates are local calendar days. Adding hours or converting to UTC can move a reminder.
export function browserDay(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-");
}
export function weekAfter(day: string) {
  const date = new Date(day + "T12:00:00");
  date.setDate(date.getDate() + 7);
  return browserDay(date);
}
const entry = z
  .object({
    id,
    versionId: id,
    title: z.string().trim().min(1).max(200),
    company: z.string().trim().min(1).max(200),
    progress: browserProgressSchema.optional(),
  })
  .strict();
const list = z
  .array(entry)
  .max(browserRoleLimit)
  .refine((rows) => new Set(rows.map((row) => row.id)).size === rows.length);
export type BrowserRole = z.infer<typeof entry>;

export function dueBrowserRoles(roles: BrowserRole[], today: string) {
  return roles
    .filter(({ progress }) => progress?.followUp && progress.followUp <= today)
    .sort((a, b) => a.progress!.followUp!.localeCompare(b.progress!.followUp!));
}

function read() {
  try {
    return window.localStorage.getItem(key) ?? "[]";
  } catch {
    return null;
  }
}
function subscribe(update: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === key || e.key === null) update();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(changed, update);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(changed, update);
  };
}
export function parseBrowserRoles(value: string | null): BrowserRole[] {
  if (!value || value.length > 40000) return [];
  try {
    return list.safeParse(JSON.parse(value)).data ?? [];
  } catch {
    return [];
  }
}

export function useBrowserRoles() {
  const value = useSyncExternalStore(subscribe, read, () => "[]");
  return useMemo(() => parseBrowserRoles(value), [value]);
}

function persist(rows: BrowserRole[]) {
  const parsed = list.safeParse(rows);
  if (!parsed.success) return false;
  try {
    if (rows.length) window.localStorage.setItem(key, JSON.stringify(parsed.data));
    else window.localStorage.removeItem(key);
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(changed));
  return true;
}

export function keepBrowserRole(job: PublishedJob) {
  const current = read();
  if (current === null || job.sources.some((source) => source.isDemo)) return false;
  const rows = parseBrowserRoles(current);
  const { id, versionId, title, company } = job;
  const progress = rows.find((row) => row.id === id)?.progress;
  return persist([
    { id, versionId, title, company, progress },
    ...rows.filter((row) => row.id !== id),
  ]);
}

export function setBrowserProgress(role: BrowserRole, progress?: BrowserProgress) {
  const rows = parseBrowserRoles(read());
  const row = rows.find((item) => item.id === role.id);
  if (!row || JSON.stringify(row.progress) !== JSON.stringify(role.progress)) return false;
  row.progress = progress;
  return persist(rows);
}

export function forgetBrowserRole(id: string) {
  const current = read();
  return current !== null && persist(parseBrowserRoles(current).filter((row) => row.id !== id));
}
export function clearBrowserRoles() {
  return persist([]);
}
