"use client";
import { useEffect, useRef, useState } from "react";

/** Native details can be opened before React subscribes to the browser's toggle event. */
export function useDetailsOpen(initial = false) {
  const details = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(initial);
  useEffect(() => {
    if (details.current?.open) setOpen(true);
  }, []);
  return { details, open, setOpen };
}
