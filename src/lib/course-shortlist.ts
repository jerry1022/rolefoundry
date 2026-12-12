"use client";

import { useMemo, useSyncExternalStore } from "react";
import { courseShortlistLimit } from "@/modules/learning/practice-selection";
import { z } from "zod";

export const courseShortlistAnchor = "course-shortlist";

const key = "rolefoundry:course-shortlist:v1";
const changed = "rolefoundry:course-shortlist-changed";
const empty = "[]";
export { courseShortlistLimit };
const schema = z
  .array(
    z
      .object({
        id: z.uuid(),
        title: z.string().min(1).max(200),
        rehearsal: z
          .object({ versionId: z.uuid(), version: z.number().int().positive() })
          .strict()
          .optional(),
      })
      .strict(),
  )
  .max(courseShortlistLimit)
  .refine((rows) => new Set(rows.map(({ id }) => id)).size === rows.length);
export type SavedCourse = z.infer<typeof schema>[number];
let browserFallback: string | undefined;

function read() {
  if (browserFallback !== undefined) return browserFallback;
  try {
    return localStorage.getItem(key) ?? empty;
  } catch {
    return empty;
  }
}

function subscribe(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(changed, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(changed, onChange);
  };
}

function parse(raw: string): SavedCourse[] {
  if (raw.length > 4096) return [];
  try {
    return schema.safeParse(JSON.parse(raw)).data ?? [];
  } catch {
    return [];
  }
}

export function useCourseShortlist() {
  const snapshot = useSyncExternalStore(subscribe, read, () => empty);
  return { courses: useMemo(() => parse(snapshot), [snapshot]), persistent: !browserFallback };
}

export function toggleShortlistedCourse(course: SavedCourse) {
  const rows = parse(read());
  save(
    rows.some(({ id }) => id === course.id)
      ? rows.filter(({ id }) => id !== course.id)
      : [...rows, { id: course.id, title: course.title }],
  );
}

/** Add a freshly checked course without toggling an existing entry or discarding its progress. */
export function addShortlistedCourse(course: SavedCourse) {
  const rows = parse(read());
  if (rows.length >= courseShortlistLimit || rows.some(({ id }) => id === course.id)) return;
  save([...rows, { id: course.id, title: course.title }]);
}

export function setShortlistRehearsal(
  course: { id: string; versionId: string; version: number },
  complete: boolean,
) {
  const rows = parse(read());
  const saved = rows.find(({ id }) => id === course.id);
  if (!saved) return;
  const existing = saved.rehearsal;
  if (complete) {
    if (existing && (existing.version > course.version || existing.versionId === course.versionId))
      return;
  } else if (existing?.versionId !== course.versionId) {
    return;
  }
  const rehearsal = complete ? { versionId: course.versionId, version: course.version } : undefined;
  save(rows.map((row) => (row.id === course.id ? { ...row, rehearsal } : row)));
}

function save(rows: SavedCourse[]) {
  const next = schema.safeParse(rows);
  if (!next.success) return;
  const serialized = JSON.stringify(next.data);
  try {
    if (next.data.length) localStorage.setItem(key, serialized);
    else localStorage.removeItem(key);
    browserFallback = undefined;
  } catch {
    browserFallback = serialized;
  }
  window.dispatchEvent(new Event(changed));
}
