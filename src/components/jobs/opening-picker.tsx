"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import type { CatalogClient } from "@/modules/jobs/ports";
import { localizedJobText, type PublishedJob } from "@/modules/jobs/model";
import { searchSkills } from "@/modules/jobs/search-skills";
import { hasRecentSourceValidation } from "@/modules/jobs/source-checks";
import { useBrowserRoles } from "./browser-roles";
import styles from "./opening-picker.module.css";

export default function OpeningPicker({
  jobs,
  prompt,
  label,
  heading: Heading,
  children,
}: {
  jobs: Pick<CatalogClient, "list">;
  prompt: string;
  label: string;
  heading: "h2" | "h3";
  children: (job: PublishedJob) => ReactNode;
}) {
  const { t, locale } = useI18n();
  const saved = useBrowserRoles();
  const [selected, setSelected] = useState("");
  const [failed, setFailed] = useState(false);
  const [sample, setSample] = useState<{ jobs: PublishedJob[]; more: boolean; now: number }>();
  useEffect(() => {
    if (failed) return;
    const controller = new AbortController();
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      void jobs
        .list(
          { q: "", sort: "newest", limit: 50 },
          AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
        )
        .then((page) => {
          if (controller.signal.aborted) return;
          const now = Date.now();
          setSample({ jobs: searchSkills(page.data, now).eligible, now, more: !!page.nextCursor });
        })
        .catch(() => {
          if (!controller.signal.aborted) setFailed(true);
        });
    });
    return () => controller.abort();
  }, [failed, jobs]);
  if (failed)
    return (
      <button className="text-link" type="button" onClick={() => setFailed(false)}>
        {t("Job list unavailable. Retry search")}
      </button>
    );
  if (!sample) return <p role="status">{t("Loading public requirements…")}</p>;
  const current = sample.jobs.find((job) => job.versionId === selected);
  const isSaved = (job: PublishedJob) =>
    saved.some((row) => row.id === job.id && row.versionId === job.versionId);
  const title = (job: PublishedJob) =>
    [job.company, localizedJobText(job, locale).title, job.location].filter(Boolean).join(" · ");
  return (
    <div className={styles.picker}>
      <p>{prompt}</p>
      {sample.more && <p className="muted">{t("This sample uses the first 50 results only.")}</p>}
      {sample.jobs.length ? (
        <label>
          {label}
          <select
            className="text-input"
            value={selected}
            onChange={(event) => setSelected(event.target.value)}
          >
            <option value="">{t("Choose a published role")}</option>
            {[...sample.jobs]
              .sort((a, b) => Number(isSaved(b)) - Number(isSaved(a)))
              .map((job) => (
                <option key={job.versionId} value={job.versionId}>
                  {isSaved(job) ? t("Saved in this browser.") + " · " : ""}
                  {title(job)}
                </option>
              ))}
          </select>
        </label>
      ) : (
        <p role="status">{t("No published roles available")}</p>
      )}
      {current && (
        <>
          <Heading>{title(current)}</Heading>
          <span className="muted">
            {hasRecentSourceValidation(current.sources, sample.now)
              ? t("Source verified in the past 7 days")
              : t("No recent verification")}
          </span>
          {children(current)}
        </>
      )}
      <Link href="/jobs/" prefetch={false} className="text-link">
        {t("Search jobs")}
      </Link>
    </div>
  );
}
