"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useI18n } from "@/lib/i18n";
import { applicationSchema } from "@/modules/applications/model";
import { applicationStudyId, applicationWorkSampleId } from "@/modules/applications/record-state";
import { preparationTrackerTarget } from "@/modules/outcomes/job-draft";
import { createBrowserTransport } from "@/modules/platform/browser-http";
import { GuardedLink } from "../ui/navigation-guard";

const request = createBrowserTransport();

export function WarmupStudyReturn({ jobId }: { jobId: string }) {
  const { t } = useI18n();
  const params = useSearchParams();
  const requested = params.has("fromApplication");
  const target = preparationTrackerTarget(params.toString());
  const applicationId = target?.jobId === jobId ? target.id : null;
  const [lookup, setLookup] = useState<{ applicationId: string; jobId: string; valid: boolean }>();

  useEffect(() => {
    if (!applicationId) return;
    const id = applicationId;
    let active: AbortController | undefined;
    function check() {
      active?.abort();
      setLookup(undefined);
      if (document.hidden) return;
      const controller = new AbortController();
      active = controller;
      void request(`applications/${encodeURIComponent(id)}`, {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]),
      })
        .then(({ data }) => {
          if (controller.signal.aborted) return;
          const application = applicationSchema.parse(data);
          setLookup({
            applicationId: id,
            jobId,
            valid:
              application.id === id &&
              application.targetKind === "catalog" &&
              application.jobId === jobId,
          });
        })
        .catch(() => {
          if (!controller.signal.aborted) setLookup({ applicationId: id, jobId, valid: false });
        });
    }
    check();
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      active?.abort();
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [applicationId, jobId]);

  if (!requested)
    return (
      <GuardedLink className="text-link" href={`/applications/?job=${jobId}`} prefetch={false}>
        {t("Open in application tracker")}
      </GuardedLink>
    );

  const current = lookup?.applicationId === applicationId && lookup.jobId === jobId ? lookup : null;
  if (!applicationId || current?.valid === false)
    return (
      <span className="muted" role="status">
        {t("This tracked application is unavailable. You can keep practicing here.")}
      </span>
    );
  if (!current) return <span role="status">{t("Loading your tracked role…")}</span>;

  return <WarmupApplicationActions applicationId={applicationId} returnToStudy />;
}

export function WarmupApplicationActions({
  applicationId,
  returnToStudy = false,
}: {
  applicationId: string;
  returnToStudy?: boolean;
}) {
  const { t } = useI18n();
  const tracker = `/applications/?application=${applicationId}`;
  return (
    <>
      <GuardedLink
        className="text-link"
        prefetch={false}
        href={returnToStudy ? `${tracker}#${applicationStudyId}` : tracker}
      >
        {t("Back to tracked application")}
      </GuardedLink>
      <GuardedLink
        className="text-link"
        prefetch={false}
        href={`${tracker}#${applicationWorkSampleId}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        {t("Add a work sample to this application")}
        <span className="sr-only"> · {t("Opens in a new tab")}</span>
      </GuardedLink>
    </>
  );
}
