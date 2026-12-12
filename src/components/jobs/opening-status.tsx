"use client";
import { useState } from "react";
import Link from "next/link";
import { CircleCheck, CircleHelp, SearchCheck } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { checkOpeningAvailability } from "@/modules/jobs/adapters/http-client";
import { parseEmployerPosting, type OpeningAvailability } from "@/modules/jobs/employer-posting";
import { querySchema, type PublishedJob } from "@/modules/jobs/model";
import { jobSearchHref } from "@/modules/jobs/search-link";
import { employerStatusLabel } from "./employer-status-label";

export function OpeningStatus({ job, sourceId }: { job: PublishedJob; sourceId: string }) {
  const { t, locale } = useI18n();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<OpeningAvailability | "failed" | null>(null);
  const source = job.sources.find((item) => !item.isDemo && item.id === sourceId);
  if (!source || !parseEmployerPosting(source.url)) return null;
  const url = source.url;
  async function lookup() {
    setBusy(true);
    try {
      const value = await checkOpeningAvailability(job.id, job.versionId, sourceId);
      setResult(value.url === url ? value : "failed");
    } catch {
      setResult("failed");
    } finally {
      setBusy(false);
    }
  }
  const response = result && result !== "failed" ? result : null;
  const status = response?.status ?? "unavailable";
  const Icon = status === "listed" ? CircleCheck : CircleHelp;
  return (
    <div className="opening-status">
      <button className="text-link" type="button" onClick={() => void lookup()} disabled={busy}>
        <SearchCheck size={17} aria-hidden="true" />
        {t("Check the employer’s listing")}
      </button>
      <div role="status" aria-live="polite">
        {busy
          ? t("Checking the employer’s job board…")
          : result && (
              <>
                <span className="opening-observation">
                  <Icon size={16} aria-hidden="true" />
                  {employerStatusLabel(status, t)}
                  {response && status !== "unavailable" && (
                    <time dateTime={response.checkedAt}>
                      {new Intl.DateTimeFormat(locale, {
                        dateStyle: "short",
                        timeStyle: "short",
                      }).format(new Date(response.checkedAt))}
                    </time>
                  )}
                </span>
                {status === "not-listed" ? (
                  <p>
                    {t("Check the original link before spending time on this application.")}{" "}
                    <Link
                      className="text-link"
                      prefetch={false}
                      href={jobSearchHref(
                        querySchema.parse({ specialization: job.specialization, sort: "newest" }),
                      )}
                    >
                      {t("Find similar roles")}
                    </Link>
                  </p>
                ) : (
                  status === "unavailable" && (
                    <p>
                      {t("Open the original posting to check whether applications are still open.")}
                    </p>
                  )
                )}
              </>
            )}
      </div>
    </div>
  );
}
