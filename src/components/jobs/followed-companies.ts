"use client";

import { useMemo, useSyncExternalStore } from "react";
import { z } from "zod";
import { companyKey } from "../../modules/jobs/company-directory";

export const companyFollowLimit = 30;
const storageKey = "rolefoundry:followed-companies:v1";
const changed = "rolefoundry:followed-companies-changed";
const row = z
  .object({
    company: z.string().trim().min(1).max(200),
    through: z.number().int().min(0).max(8640000000000000),
  })
  .strict();
export type FollowedCompany = z.infer<typeof row>;
const list = z
  .array(row)
  .max(companyFollowLimit)
  .refine((rows) => new Set(rows.map((r) => companyKey(r.company))).size === rows.length);

export function parseCompanyFollows(value: string | null): FollowedCompany[] | null {
  if (!value || value.length > 48000) return null;
  try {
    return list.safeParse(JSON.parse(value)).data ?? null;
  } catch {
    return null;
  }
}

function read() {
  try {
    return window.localStorage.getItem(storageKey) ?? "[]";
  } catch {
    return null;
  }
}
function subscribe(update: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === null || event.key === storageKey) update();
  }
  window.addEventListener("storage", onStorage);
  window.addEventListener(changed, update);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(changed, update);
  };
}
export function useCompanyFollows() {
  const raw = useSyncExternalStore(subscribe, read, () => "[]");
  return useMemo(() => parseCompanyFollows(raw), [raw]);
}

// Read the latest list for each change. A stale tab cannot reset another tab's review.
export function changeCompanyFollow(
  company: string,
  expected: number | undefined,
  next: number | undefined,
) {
  const rows = parseCompanyFollows(read());
  if (!rows) return false;
  const key = companyKey(company);
  const current = rows.find((r) => companyKey(r.company) === key);
  if (
    current?.through !== expected ||
    (expected !== undefined && next !== undefined && next < expected)
  )
    return false;
  const result = rows.filter((r) => r !== current);
  if (next !== undefined) result.unshift({ company, through: next });
  const parsed = list.safeParse(result);
  if (!parsed.success) return false;
  try {
    if (result.length) window.localStorage.setItem(storageKey, JSON.stringify(parsed.data));
    else window.localStorage.removeItem(storageKey);
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(changed));
  return true;
}
