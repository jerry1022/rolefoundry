"use client";
import { useState, useMemo, useEffect } from "react";
import { useI18n } from "@/lib/i18n";
import type { CatalogPage } from "@/modules/jobs/model";
import type { CatalogClient } from "@/modules/jobs/ports";
import type { RequirementEvidence } from "@/modules/outcomes/planner";
import type { SkillDictionary } from "@/modules/skills/model";
import { RelatedJobResults } from "./related-job-results";
import styles from "./resume-examples.module.css";

export function RelatedJobSearch({
  catalog,
  dictionary,
  requirements,
  originId,
  requiredOnly,
}: {
  catalog: Pick<CatalogClient, "list">;
  dictionary: SkillDictionary;
  requirements: RequirementEvidence[];
  originId: string | null;
  requiredOnly: boolean;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [jobs, setJobs] = useState<CatalogPage | null>(null);
  const [failed, setFailed] = useState(false);
  const skills = useMemo(
    () =>
      new Set(
        requirements.flatMap((item) =>
          requiredOnly && item.priority !== "mandatory" ? [] : item.skillIds,
        ),
      ),
    [requirements, requiredOnly],
  );
  useEffect(() => {
    if (!open || jobs || failed) return;
    const controller = new AbortController();
    // Always request the same public page. No job description, extracted skills or resume text in the request.
    void catalog
      .list({ q: "", limit: 50 }, AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]))
      .then((result) => {
        if (!controller.signal.aborted) setJobs(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [open, catalog, jobs, failed, originId]);
  if (!skills.size && !open && !jobs) return null;
  return (
    <details className={styles.box} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{t("Find public jobs with similar requirements")}</summary>
      {(open || jobs) && (
        <>
          <p>
            {t(
              "The browser compares skill terms in the visible excerpts with required tags in public jobs. Your description stays out of the search request.",
            )}
          </p>
          {jobs ? (
            <RelatedJobResults
              page={jobs}
              catalog={catalog}
              originId={originId}
              dictionary={dictionary}
              skills={skills}
              heading="h3"
              empty={
                skills.size
                  ? t("No shared required tags found in these jobs. Try the full job list.")
                  : t("No skill terms found in these excerpts. Try showing all requirements.")
              }
            />
          ) : !skills.size ? (
            <p role="status">
              {t("No skill terms found in these excerpts. Try showing all requirements.")}
            </p>
          ) : failed ? (
            <button type="button" className="button secondary" onClick={() => setFailed(false)}>
              {t("Job list unavailable. Retry search")}
            </button>
          ) : (
            <p role="status">{t("Loading public requirements…")}</p>
          )}
        </>
      )}
    </details>
  );
}
