"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import type { PublishedJob } from "@/modules/jobs/model";
import type { CatalogClient } from "@/modules/jobs/ports";
import { searchSkills } from "@/modules/jobs/search-skills";
import { ApplicationError } from "@/modules/platform/errors";
import type { BrowserRole } from "./browser-roles";

type Lookup = "loading" | "offline" | "unpublished" | "ineligible" | PublishedJob;

export function useBrowserRoleLookup(
  row: BrowserRole,
  sample: PublishedJob[] | undefined,
  catalog: CatalogClient,
  onResolved?: (job: PublishedJob) => void,
) {
  const [lookup, setLookup] = useState<Lookup>();
  const request = useRef<AbortController | null>(null);
  // A continuation can add unrelated jobs without invalidating an explicit lookup.
  // Starting a new search clears the sample and cancels all pending row requests.
  const loaded = sample !== undefined;
  const match = sample?.find((candidate) => candidate.id === row.id);
  useEffect(() => {
    setLookup(undefined);
    return () => request.current?.abort();
  }, [loaded, match, row.id]);
  // The sample is anonymous. Looking up a specific public ID requires a separate click.
  async function checkOne() {
    const controller = new AbortController();
    request.current = controller;
    setLookup("loading");
    try {
      const result = await catalog.find(
        row.id,
        AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      );
      if (controller.signal.aborted) return;
      if (result.id !== row.id) setLookup("offline");
      else {
        const job = searchSkills([result], Date.now()).eligible[0];
        setLookup(job ?? "ineligible");
        if (job) onResolved?.(job);
      }
    } catch (error) {
      if (!controller.signal.aborted)
        setLookup(
          error instanceof ApplicationError && error.status === 404 ? "unpublished" : "offline",
        );
    }
  }

  const job = match ?? (typeof lookup === "object" ? lookup : undefined);

  return { job, lookup, checkOne };
}

export function BrowserRoleLookup({
  title,
  lookup,
  checkOne,
}: {
  title: string;
  lookup?: Lookup;
  checkOne: () => void;
}) {
  const { t } = useI18n();
  return (
    <>
      <p className="muted" aria-live="polite">
        {lookup === "offline"
          ? t("This role could not load. Please try again.")
          : lookup === "unpublished"
            ? t("This role is no longer publicly available.")
            : lookup === "ineligible"
              ? t("This listing needs a source review before comparison.")
              : t("Outside this sample. Look up this saved role individually.")}
      </p>
      <button
        className="text-link"
        type="button"
        disabled={lookup === "loading"}
        onClick={checkOne}
      >
        {lookup === "loading"
          ? t("Loading public requirements…")
          : lookup
            ? t("Check this role again")
            : t("Look up this role")}
        <span className="sr-only"> · {title}</span>
      </button>
    </>
  );
}
