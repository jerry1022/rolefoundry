"use client";
import { useEffect, useRef, useState } from "react";
/** Checkbox order does not change the meaning of a preference or skill selection. */
function canonical(value: object) {
  return JSON.stringify(
    Object.entries(value)
      .map(([key, field]) => [key, Array.isArray(field) ? [...field].sort() : field])
      .sort(([a], [b]) => String(a).localeCompare(String(b))),
  );
}
/** Reports edits synchronously, before a fast link click can observe an older React render. */
export function useDraftFields<T extends object>(
  initial: T,
  onDirtyChange?: (dirty: boolean) => void,
) {
  const [value, setValue] = useState(initial),
    [baseline] = useState(() => canonical(initial));
  const current = useRef(value),
    report = useRef(onDirtyChange);
  current.current = value;
  report.current = onDirtyChange;
  useEffect(() => {
    report.current?.(canonical(current.current) !== baseline);
    return () => report.current?.(false);
  }, [baseline]);
  function edit(patch: Partial<T>) {
    const next = { ...current.current, ...patch };
    current.current = next;
    report.current?.(canonical(next) !== baseline);
    setValue(next);
  }
  return [value, edit] as const;
}
