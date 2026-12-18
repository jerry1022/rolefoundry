"use client";

import { useEffect, useRef, useState } from "react";
import type { CatalogPage } from "@/modules/jobs/model";
import { appendCatalogPage } from "@/modules/jobs/catalog-sample";
import type { CatalogClient } from "@/modules/jobs/ports";
import { expandRelatedCatalog } from "@/modules/jobs/related-catalog";
import { useI18n } from "@/lib/i18n";
import styles from "./resume-examples.module.css";

export type RelatedCatalog = { page: CatalogPage; catalog: Pick<CatalogClient, "list"> };

export function useRelatedCatalog({ page, catalog }: RelatedCatalog) {
  const [sample, setSample] = useState(() => appendCatalogPage(undefined, page, Date.now()));
  const [status, setStatus] = useState<"ready" | "changed" | "failed">("ready");
  const [progress, setProgress] = useState<number | null>(null);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  function cancel() {
    pending.current?.abort();
    pending.current = null;
    setProgress(null);
  }

  async function expand() {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    const start = status === "changed" ? undefined : (sample ?? undefined);
    setProgress(start?.jobs.length ?? 0);
    try {
      const result = await expandRelatedCatalog(catalog, start, controller.signal, (loaded) => {
        if (!controller.signal.aborted) setProgress(loaded.jobs.length);
      });
      if (controller.signal.aborted) return;
      // Keep the selected cards stable while loading. A partial network failure
      // can resume from the last complete page without replaying the first.
      if (result.sample) setSample(result.sample);
      setStatus(!result.sample ? "changed" : result.status);
    } catch (error) {
      if (!controller.signal.aborted) throw error;
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setProgress(null);
      }
    }
  }
  return { sample, status, progress, expand, cancel };
}

export function RelatedCatalogControls({ scan }: { scan: ReturnType<typeof useRelatedCatalog> }) {
  const { t } = useI18n();
  const { sample, status, progress, expand, cancel } = scan;
  if (!sample?.nextCursor && status === "ready") {
    if (!sample?.limited) return null;
    return (
      <p className="muted">
        {t("Reached the six-page limit. Search the full catalog for more roles.")}
      </p>
    );
  }
  return (
    <div className={styles.expand}>
      <p aria-live="polite">
        {progress !== null
          ? t("Loading public listings · {count} collected", { count: progress })
          : status === "changed"
            ? t("The catalog changed. Restart the search to compare one current set of jobs.")
            : status === "failed"
              ? t("Some listings could not load. You can retry from the last page.")
              : t(
                  "More listings are available. Compare up to six pages here without sending your text or filters.",
                )}
      </p>
      {progress !== null ? (
        <button type="button" className="button secondary" onClick={cancel}>
          {t("Cancel")}
        </button>
      ) : (
        <button type="button" className="button secondary" onClick={() => void expand()}>
          {status === "changed"
            ? t("Restart job search")
            : status === "failed"
              ? t("Retry loading jobs")
              : t("Compare more public jobs")}
        </button>
      )}
    </div>
  );
}
