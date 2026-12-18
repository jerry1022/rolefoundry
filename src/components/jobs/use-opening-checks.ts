"use client";

import { useRef, useState } from "react";
import { useCatalogChecks } from "./catalog-checks";
import { checkOpeningAvailability } from "@/modules/jobs/adapters/http-client";
import { parseEmployerPosting, type OpeningAvailability } from "@/modules/jobs/employer-posting";
import type { PublishedJob } from "@/modules/jobs/model";

type Opening = Pick<PublishedJob, "id" | "versionId"> & {
  sources: Pick<PublishedJob["sources"][number], "id" | "isDemo" | "url">[];
};
type Result = OpeningAvailability | "failed" | "checking";

export function useOpeningChecks(shareInCatalog = false) {
  const context = useCatalogChecks();
  const shared = shareInCatalog ? context : null;
  const [results, setResults] = useState<Record<string, { value: Result; withdrawn: boolean }>>({});
  const localPending = useRef(new Set<string>());

  // A result belongs only to this publication and its selected employer link.
  return function getCheck(job: Opening, sourceId?: string) {
    const source = job.sources.find((item) => !item.isDemo && item.id === sourceId);
    if (!source || !parseEmployerPosting(source.url)) return;
    const { id, url } = source;
    const key = JSON.stringify([job.id, job.versionId, id, url]);
    const result = shared ? shared.results.get(key)?.value : results[key]?.value;
    function update(value: Result) {
      if (shared) return shared.update(key, value);
      // Only a positive response for this exact source can reverse an earlier delisting.
      setResults((previous) => {
        const withdrawn =
          typeof value === "object" && value.status !== "unavailable"
            ? value.status === "not-listed"
            : (previous[key]?.withdrawn ?? false);
        return { ...previous, [key]: { value, withdrawn } };
      });
    }
    async function run(onObservation?: (result: OpeningAvailability | null) => void) {
      const pending = shared?.pending ?? localPending.current;
      if (pending.has(key)) return;
      pending.add(key);
      update("checking");
      onObservation?.(null);
      try {
        const value = await checkOpeningAvailability(job.id, job.versionId, id);
        if (value.url !== url) return update("failed");
        update(value);
        onObservation?.(value);
      } catch {
        update("failed");
      } finally {
        pending.delete(key);
      }
    }
    const withdrawn = shared
      ? typeof result === "object" && result.status === "not-listed"
      : (results[key]?.withdrawn ?? false);
    return { url, result, run, withdrawn };
  };
}
