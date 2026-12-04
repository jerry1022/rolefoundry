"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createBrowserTransport } from "@/modules/platform/browser-http";

const transport = createBrowserTransport();
export class ObsoleteInterviewRequest extends Error {}

/** Server-verified ownership bounds every request and the lifetime of private child state. */
export function useInterviewOwnerScope(clear: () => void) {
  const [scopeKey, setScopeKey] = useState(0);
  const generation = useRef(0),
    owner = useRef<string | null>(null),
    mounted = useRef(true),
    controllers = useRef(new Set<AbortController>());
  const abort = useCallback(() => {
    for (const controller of controllers.current) controller.abort();
    controllers.current.clear();
  }, []);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      abort();
    };
  }, [abort]);
  const isCurrent = useCallback(
    () => mounted.current && generation.current === scopeKey,
    [scopeKey],
  );
  const invalidate = useCallback(() => {
    // An unauthenticated initial load has no private owner tree to replace.
    if (owner.current !== null) {
      generation.current++;
      setScopeKey(generation.current);
    }
    owner.current = null;
    abort();
    clear();
  }, [abort, clear]);
  const acceptOwner = useCallback(
    (next: string) => {
      if (!isCurrent()) return false;
      if (owner.current !== null && owner.current !== next) {
        invalidate();
        owner.current = next;
        return false;
      }
      owner.current = next;
      return true;
    },
    [invalidate, isCurrent],
  );
  const request = useCallback(
    async (path: string, options: Parameters<typeof transport>[1] = {}) => {
      if (!isCurrent()) throw new ObsoleteInterviewRequest();
      const controller = new AbortController();
      controllers.current.add(controller);
      try {
        const result = await transport(path, {
          ...options,
          signal: options.signal
            ? AbortSignal.any([options.signal, controller.signal])
            : controller.signal,
        });
        if (!isCurrent() || controller.signal.aborted) throw new ObsoleteInterviewRequest();
        return result;
      } catch (error) {
        if (!isCurrent() || controller.signal.aborted) throw new ObsoleteInterviewRequest();
        throw error;
      } finally {
        controllers.current.delete(controller);
      }
    },
    [isCurrent],
  );
  return { scopeKey, request, isCurrent, invalidate, acceptOwner };
}
