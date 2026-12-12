"use client";

import { useRef, useState } from "react";
import { checkOpeningAvailability } from "@/modules/jobs/adapters/http-client";
import { parseEmployerPosting, type OpeningAvailability } from "@/modules/jobs/employer-posting";
import type { PublishedJob } from "@/modules/jobs/model";

type Opening = Pick<PublishedJob, "id" | "versionId"> & {
  sources: Pick<PublishedJob["sources"][number], "id" | "isDemo" | "url">[];
};
type Result = OpeningAvailability | "failed" | "checking";

export function useOpeningChecks() {
  const [results, setResults] = useState<Record<string, Result>>({});
  const pending = useRef(new Set<string>());

  // A result belongs only to this publication and its selected employer link.
  return function getCheck(job: Opening, sourceId?: string) {
    const source = job.sources.find((item) => !item.isDemo && item.id === sourceId);
    if (!source || !parseEmployerPosting(source.url)) return;
    const { id, url } = source;
    const key = JSON.stringify([job.id, job.versionId, id, url]);
    const result = results[key];
    function update(value: Result) {
      setResults((previous) => ({ ...previous, [key]: value }));
    }
    async function run(onObservation?: (result: OpeningAvailability | null) => void) {
      if (pending.current.has(key)) return;
      pending.current.add(key);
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
        pending.current.delete(key);
      }
    }
    return { url, result, run };
  };
}
