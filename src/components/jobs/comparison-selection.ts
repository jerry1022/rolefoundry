import { useMemo, useSyncExternalStore } from "react";
import { z } from "zod";
import { maxComparedRoles } from "@/modules/jobs/comparison";

const storageKey = "rolefoundry:job-comparison:v1";
const changedEvent = "rolefoundry:job-comparison-changed";
const empty = "[]";
const selectionSchema = z
  .array(
    z.object({
      id: z.uuid().transform((value) => value.toLowerCase()),
      title: z.string().min(1).max(200),
    }),
  )
  .max(maxComparedRoles)
  .refine((values) => new Set(values.map(({ id }) => id)).size === values.length);

let browserFallback: string | undefined;

function read() {
  if (browserFallback !== undefined) return browserFallback;
  try {
    return window.localStorage.getItem(storageKey) ?? empty;
  } catch {
    return empty;
  }
}

function subscribe(onChange: () => void) {
  const changedStorage = (event: StorageEvent) => {
    if (event.key === storageKey || event.key === null) onChange();
  };
  window.addEventListener("storage", changedStorage);
  window.addEventListener(changedEvent, onChange);
  return () => {
    window.removeEventListener("storage", changedStorage);
    window.removeEventListener(changedEvent, onChange);
  };
}

function parse(raw: string) {
  if (raw.length > 4096) return [];
  try {
    return selectionSchema.safeParse(JSON.parse(raw)).data ?? [];
  } catch {
    return [];
  }
}

function save(selection: z.infer<typeof selectionSchema>) {
  const serialized = JSON.stringify(selection);
  try {
    if (selection.length) window.localStorage.setItem(storageKey, serialized);
    else window.localStorage.removeItem(storageKey);
    browserFallback = undefined;
  } catch {
    browserFallback = serialized;
  }
  window.dispatchEvent(new Event(changedEvent));
}

export function toggleComparedRole(id: string, title: string) {
  const selection = parse(read());
  const normalizedId = id.toLowerCase();
  if (selection.some((role) => role.id === normalizedId)) {
    save(selection.filter((role) => role.id !== normalizedId));
    return;
  }
  const next = selectionSchema.safeParse([...selection, { id: normalizedId, title }]);
  if (next.success) save(next.data);
}

export function removeComparedRole(id: string) {
  const selection = parse(read());
  const remaining = selection.filter((role) => role.id !== id.toLowerCase());
  if (remaining.length !== selection.length) save(remaining);
}

export function clearComparedRoles() {
  save([]);
}

export function useComparedRoles() {
  const snapshot = useSyncExternalStore(subscribe, read, () => empty);
  return {
    roles: useMemo(() => parse(snapshot), [snapshot]),
    persistent: browserFallback === undefined,
  };
}
