"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { OpeningAvailability } from "@/modules/jobs/employer-posting";

type Check = OpeningAvailability | "failed" | "checking";
type Entry = { value: Check; expires: number };
type Checks = {
  results: ReadonlyMap<string, Entry>;
  update: (key: string, value: Check) => void;
  pending: Set<string>;
};

const CatalogChecks = createContext<Checks | null>(null);

// Tab memory only. No URL, browser storage or requests until the user checks.
// Keep the employer observation timestamp intact even on a cached response.
export function CatalogChecksProvider({ children }: { children: ReactNode }) {
  const [results, setResults] = useState<ReadonlyMap<string, Entry>>(() => new Map());
  const [pending] = useState(() => new Set<string>());
  function update(key: string, value: Check) {
    const ttl =
      value === "failed" || (typeof value === "object" && value.status === "unavailable")
        ? 30_000
        : 600_000;
    const entry = { value, expires: Date.now() + ttl };
    setResults((previous) => {
      const next = new Map(previous);
      next.delete(key);
      next.set(key, entry);
      if (next.size > 128) next.delete(next.keys().next().value!);
      return next;
    });
  }
  useEffect(() => {
    if (!results.size) return;
    const next = Math.min(...Array.from(results.values(), (entry) => entry.expires));
    function expire() {
      const now = Date.now();
      if (now < next) return;
      setResults((previous) => new Map([...previous].filter(([, entry]) => entry.expires > now)));
    }
    const timer = window.setTimeout(expire, Math.max(0, next - Date.now()));
    window.addEventListener("pageshow", expire);
    document.addEventListener("visibilitychange", expire);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", expire);
      document.removeEventListener("visibilitychange", expire);
    };
  }, [results]);
  return (
    <CatalogChecks.Provider value={{ results, update, pending }}>{children}</CatalogChecks.Provider>
  );
}

export function useCatalogChecks() {
  return useContext(CatalogChecks);
}
