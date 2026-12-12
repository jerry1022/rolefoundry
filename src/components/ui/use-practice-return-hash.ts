"use client";

import { useSyncExternalStore } from "react";

function subscribe(update: () => void) {
  if (process.env.NEXT_PUBLIC_IDENTITY_ENABLED !== "true") return () => {};
  window.addEventListener("hashchange", update);
  return () => window.removeEventListener("hashchange", update);
}

function snapshot() {
  return process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" ? window.location.hash : "";
}

// The client validates the fragment as either a project or interview reference.
// Nothing from the hash should be sent with a course or worksheet request.
export function usePracticeReturnHash() {
  return useSyncExternalStore(subscribe, snapshot, () => "");
}
