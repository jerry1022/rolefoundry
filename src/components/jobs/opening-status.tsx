"use client";
import { useEffect, useState } from "react";
import "./opening-status.css";
import Link from "next/link";
import { CircleCheck, CircleHelp, SearchCheck } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { checkOpeningAvailability } from "@/modules/jobs/adapters/http-client";
import { parseEmployerPosting, type OpeningAvailability } from "@/modules/jobs/employer-posting";
import { querySchema, type JobQuery, type PublishedJob } from "@/modules/jobs/model";
import { jobSearchHref } from "@/modules/jobs/search-link";
import { employerStatusLabel } from "./employer-status-label";

export function OpeningStatus({
  job,
  sourceId,
  search,
  onListingCheck,
  onObservation,
}: {
  job: Pick<PublishedJob, "id" | "versionId" | "title" | "company" | "specialization"> & {
    sources: Pick<PublishedJob["sources"][number], "id" | "isDemo" | "url">[];
  };
  onObservation?: (observation: OpeningAvailability | null) => void;
  sourceId: string;
  search?: JobQuery;
  onListingCheck?: (version: string, listed: boolean) => void;
}) {
  const { t, locale } = useI18n();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<OpeningAvailability | "failed" | null>(null);
  const source = job.sources.find((item) => !item.isDemo && item.id === sourceId);
  // Only the current mounted card can affect local suggestions. An unknown
  // response must never undo an earlier explicit negative observation.
  useEffect(() => {
    if (
      result &&
      result !== "failed" &&
      result.url === source?.url &&
      result.status !== "unavailable"
    )
      onListingCheck?.(job.versionId, result.status === "listed");
  }, [job.versionId, source?.url, result, onListingCheck]);
  if (!source || !parseEmployerPosting(source.url)) return null;
  const url = source.url;
  const inList = Boolean(search || onObservation || onListingCheck);
  async function lookup() {
    setBusy(true);
    onObservation?.(null);
    try {
      const value = await checkOpeningAvailability(job.id, job.versionId, sourceId);
      if (value.url !== url) {
        setResult("failed");
        return;
      }
      setResult(value);
      onObservation?.(value);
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
        {inList && (
          <span className="sr-only">
            {" "}
            · {job.company} · {job.title}
          </span>
        )}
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
                      target={inList ? "_blank" : undefined}
                      rel={inList ? "noopener noreferrer" : undefined}
                      className="text-link"
                      prefetch={false}
                      href={jobSearchHref(
                        querySchema.parse({
                          specialization: job.specialization,
                          sort: "newest",
                          location: search?.location,
                          workplace: search?.workplace,
                          salaryDisclosure: search?.salaryDisclosure,
                          workAuthorizationDisclosure: search?.workAuthorizationDisclosure,
                          freshness: search?.freshness,
                        }),
                      )}
                    >
                      {t("Find similar roles")}
                      {inList && <span className="sr-only"> · {t("Opens in a new tab")}</span>}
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
      {inList && !busy && result && (
        <a className="text-link" href={url} target="_blank" rel="noopener noreferrer">
          {t("View original opening")}
          <span className="sr-only">
            {" "}
            · {job.title} · {t("Opens in a new tab")}
          </span>
        </a>
      )}
    </div>
  );
}
