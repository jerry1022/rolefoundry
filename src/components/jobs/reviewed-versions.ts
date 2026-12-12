"use client";
import { useMemo, useSyncExternalStore } from "react";
import { z } from "zod";

// A new publication has a new version ID and should resurface automatically.
const key = "rolefoundry:reviewed-versions:v1";
const changed = "rolefoundry:reviewed-versions-changed";
export const reviewLimit = 250;
const version = z.uuid();
const versions = z.array(version).max(reviewLimit);

export function parseReviewedVersions(value: string | null) {
  if (!value || value.length > 11000) return new Set<string>();
  try {
    return new Set(versions.safeParse(JSON.parse(value)).data ?? []);
  } catch {
    return new Set<string>();
  }
}

function read() {
  try {
    return window.localStorage.getItem(key) ?? "[]";
  } catch {
    return null;
  }
}

function subscribe(update: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === key) update();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(changed, update);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(changed, update);
  };
}

export function useReviewedVersions() {
  const snapshot = useSyncExternalStore(subscribe, read, () => "[]");
  return useMemo(() => parseReviewedVersions(snapshot), [snapshot]);
}

export function nextReviews(previous: ReadonlySet<string>, id: string, reviewed: boolean) {
  const rows = [...previous].filter((row) => row !== id);
  if (reviewed) rows.unshift(id);
  return rows.slice(0, reviewLimit);
}

function write(rows: string[]) {
  try {
    if (rows.length) window.localStorage.setItem(key, JSON.stringify(rows));
    else window.localStorage.removeItem(key);
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(changed));
  return true;
}

export function setReviewedVersion(id: string, reviewed: boolean) {
  const current = read();
  if (current === null || !version.safeParse(id).success) return false;
  return write(nextReviews(parseReviewedVersions(current), id, reviewed));
}

export function clearReviewedVersions() {
  return write([]);
}
