import { lazy, Suspense } from "react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import type { PublishedJob } from "@/modules/jobs/model";
import type { CatalogClient } from "@/modules/jobs/ports";
import { preparationFromJob } from "@/modules/outcomes/job-draft";
import type { PacketInput } from "@/modules/outcomes/model";
import { useDetailsOpen } from "../jobs/use-details-open";
import { PreparationRequirements } from "./preparation-requirements";

const OpeningPicker = lazy(() => import("../jobs/opening-picker"));

export function PacketPicker({
  catalog,
  busy,
  onPreview,
}: {
  catalog: Pick<CatalogClient, "list">;
  busy: boolean;
  onPreview: (job: PublishedJob, input: PacketInput) => void;
}) {
  const { t, locale } = useI18n();
  const picker = useDetailsOpen();
  return (
    <details
      className="packet-picker"
      ref={picker.details}
      onToggle={(event) => picker.setOpen(event.currentTarget.open)}
    >
      <summary>{t("Start with a published opening")}</summary>
      {picker.open && (
        <Suspense fallback={<p role="status">{t("Loading public requirements…")}</p>}>
          <OpeningPicker
            jobs={catalog}
            heading="h3"
            label={t("Opening for application preparation")}
            prompt={t(
              "Preview the original posting without a resume. Check the employer’s site before applying.",
            )}
          >
            {(job) => {
              const full = preparationFromJob(job, locale);
              return (
                <>
                  <Link
                    href={`/roles/${job.id}/`}
                    prefetch={false}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-link"
                  >
                    {t("Review public role")}
                    <span className="sr-only"> · {t("Opens in a new tab")}</span>
                  </Link>
                  {full ? (
                    <button
                      className="button primary"
                      type="button"
                      disabled={busy}
                      onClick={() => onPreview(job, full)}
                    >
                      {t("Preview this application packet")}
                    </button>
                  ) : (
                    <PreparationRequirements
                      key={job.versionId}
                      job={job}
                      busy={busy}
                      onUse={(next) => onPreview(job, next)}
                    />
                  )}
                </>
              );
            }}
          </OpeningPicker>
        </Suspense>
      )}
    </details>
  );
}
