"use client";

import { useEffect, useRef, useState } from "react";
import { ApplicationError } from "@/modules/platform/errors";
import { appendCatalogPage, type CatalogSample } from "@/modules/jobs/catalog-sample";
import type { CatalogClient } from "@/modules/jobs/ports";

// Each click requests a public page. Saved IDs, notes and practice filters stay on this device.
export function usePublicCatalogSample(
  catalog: Pick<CatalogClient, "list">,
  cache: CatalogSample | undefined,
  remember: (next: CatalogSample, more: boolean) => void,
) {
  const [status, setStatus] = useState<"idle" | "busy" | "failed" | "changed" | "moreFailed">(
    "idle",
  );
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function load(more = false) {
    if (more && !cache?.nextCursor) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setStatus("busy");
    try {
      const page = await catalog.list(
        {
          q: "",
          sort: "newest",
          limit: 50,
          ...(more && { cursor: cache?.nextCursor ?? undefined }),
        },
        AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
      );
      if (controller.signal.aborted) return;
      const next = appendCatalogPage(more ? cache : undefined, page, Date.now());
      if (!next) return setStatus(cache ? "changed" : "failed");
      remember(next, more);
      setStatus("idle");
    } catch (error) {
      if (controller.signal.aborted) return;
      if (more && error instanceof ApplicationError && [400, 409].includes(error.status))
        setStatus("changed");
      else setStatus(more ? "moreFailed" : "failed");
    }
  }
  return { status, load };
}
