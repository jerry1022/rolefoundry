"use client";
import { useMemo, useSyncExternalStore } from "react";
import { z } from "zod";
import type { PublishedJob } from "@/modules/jobs/model";

const key = "rolefoundry:browser-roles:v1";
const changed = "rolefoundry:browser-roles-changed";
export const browserRoleLimit = 12;
export const savedExamplesAnchor = "saved-role-examples";
export const browserRolesAnchor = "browser-roles";
const id = z.uuid().transform((value) => value.toLowerCase());
const entry = z
  .object({
    id,
    versionId: id,
    title: z.string().trim().min(1).max(200),
    company: z.string().trim().min(1).max(200),
  })
  .strict();
const list = z
  .array(entry)
  .max(browserRoleLimit)
  .refine((rows) => new Set(rows.map((row) => row.id)).size === rows.length);
export type BrowserRole = z.infer<typeof entry>;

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
  return persist([{ id, versionId, title, company }, ...rows.filter((row) => row.id !== id)]);
}

export function forgetBrowserRole(id: string) {
  const current = read();
  return current !== null && persist(parseBrowserRoles(current).filter((row) => row.id !== id));
}
export function clearBrowserRoles() {
  return persist([]);
}
