"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { msg, useI18n } from "@/lib/i18n";
import { trackApplicationShortlist } from "@/modules/applications/adapters/http-client";
import type { TrackedShortlist } from "@/modules/applications/model";
import type { ComparisonJob } from "@/modules/jobs/comparison";
import { comparisonSignInHref } from "@/modules/jobs/role-signin";
import { ApplicationError } from "@/modules/platform/errors";

const trackingStatus = {
  unavailable: msg("No longer available"),
  limit: msg("The tracker has reached its record, event or follow-up limit."),
  retry: msg("Try tracking again"),
};

export function ComparisonTracking({ jobs }: { jobs: Pick<ComparisonJob, "id" | "title">[] }) {
  const { t } = useI18n();
  const jobIds = jobs.map((job) => job.id);
  const requestKey = useRef<string | null>(null);
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<TrackedShortlist>();
  const [error, setError] = useState<"sign-in" | "retry" | null>(null);
  async function track() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      requestKey.current ??= crypto.randomUUID();
      setResults(await trackApplicationShortlist(jobIds, requestKey.current));
    } catch (failure) {
      const needsSignIn =
        failure instanceof ApplicationError && [401, 403].includes(failure.status);
      if (needsSignIn) setResults(undefined);
      setError(needsSignIn ? "sign-in" : "retry");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="comparison-tracking">
      {error === "sign-in" ? (
        <Link className="button secondary" href={comparisonSignInHref(jobIds)} prefetch={false}>
          {t("Sign in to track the shortlist")}
        </Link>
      ) : (
        (!results || results.some(({ state }) => state === "retry")) && (
          <button
            type="button"
            className="button secondary"
            onClick={() => void track()}
            disabled={busy}
          >
            {busy
              ? t("Tracking roles…")
              : results
                ? t("Retry tracking roles")
                : t("Track shortlisted roles")}
          </button>
        )
      )}
      {error === "retry" && <p role="alert">{t("Tracking could not finish. Try again.")}</p>}
      {!!results?.length && (
        <ul className="detail-list" aria-label={t("Shortlist tracking results")}>
          {results.map((result) => {
            const job = jobs.find((item) => item.id === result.jobId);
            if (!job) return null;
            return (
              <li key={job.id}>
                {result.state === "tracked" ? (
                  <>
                    <Link
                      className="text-link"
                      prefetch={false}
                      href={`/applications/?application=${result.applicationId}`}
                    >
                      {job.title}
                    </Link>{" "}
                    · {t(result.stage)}
                  </>
                ) : (
                  <>
                    {job.title} · {t(trackingStatus[result.state])}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
