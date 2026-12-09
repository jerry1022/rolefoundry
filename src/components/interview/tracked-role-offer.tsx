"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useI18n } from "@/lib/i18n";
import type { Application } from "@/modules/applications/model";
import { canPracticeWithSavedRole } from "@/modules/applications/record-state";
import { preparationApplicationId, preparationTrackerTarget } from "@/modules/outcomes/job-draft";
import { GuardedLink } from "../ui/navigation-guard";

export function trackedRoleTarget(search: string) {
  if (search.length > 4096 || new URLSearchParams(search).has("session")) return null;
  const catalog = preparationTrackerTarget(search);
  if (catalog) return catalog;
  const id = preparationApplicationId(search);
  return id ? { id, jobId: null } : null;
}

export function matchesTrackedRole(
  record: Application,
  target: NonNullable<ReturnType<typeof trackedRoleTarget>>,
  ownerId: string,
) {
  return (
    record.id === target.id &&
    record.ownerId === ownerId &&
    (target.jobId
      ? record.targetKind === "catalog" &&
        record.jobId === target.jobId &&
        record.stage !== "Closed"
      : canPracticeWithSavedRole(record))
  );
}

type Offer = {
  id: string;
  ownerId: string;
  jobId: string | null;
  details: {
    context: string | null;
    workSampleUrl: string | null;
    saved: boolean;
  } | null;
};

export function InterviewTrackedRoleOffer({
  ownerId,
  unavailable,
  disabled,
  readApplication,
  onApply,
}: {
  ownerId: string | null;
  unavailable: boolean;
  disabled: boolean;
  readApplication: (id: string) => Promise<Application>;
  onApply: (context: string) => boolean;
}) {
  const { t } = useI18n();
  const params = useSearchParams();
  const target = trackedRoleTarget(params.toString());
  const id = target?.id;
  const jobId = target?.jobId ?? null;
  const [offer, setOffer] = useState<Offer | null>(null);
  const [applied, setApplied] = useState<{ id: string; ownerId: string; context: string } | null>(
    null,
  );
  useEffect(() => {
    if (!id || !ownerId) return;
    const applicationId = id;
    const expectedOwner = ownerId;
    let generation = 0;
    async function lookup() {
      const stamp = ++generation;
      if (document.hidden) return;
      try {
        const record = await readApplication(applicationId);
        if (stamp !== generation) return;
        const details = matchesTrackedRole(record, { id: applicationId, jobId }, expectedOwner)
          ? {
              context: jobId ? null : `${record.title} · ${record.company}`,
              workSampleUrl: record.workSampleUrl,
              saved: !jobId && record.targetKind === "catalog",
            }
          : null;
        setOffer({ id: applicationId, ownerId: expectedOwner, jobId, details });
      } catch {
        if (stamp === generation)
          setOffer({ id: applicationId, ownerId: expectedOwner, jobId, details: null });
      }
    }
    void lookup();
    window.addEventListener("focus", lookup);
    document.addEventListener("visibilitychange", lookup);
    return () => {
      generation++;
      window.removeEventListener("focus", lookup);
      document.removeEventListener("visibilitychange", lookup);
    };
  }, [id, jobId, ownerId, readApplication]);

  if (!params.has("application") && !params.has("fromApplication")) return null;
  const current =
    offer && offer.id === id && offer.jobId === jobId && offer.ownerId === ownerId ? offer : null;
  if (!id || unavailable || current?.details === null) {
    return (
      <p className="notice" role="status">
        {t("This tracked role is unavailable. You can enter interview context yourself.")}
      </p>
    );
  }
  if (!current?.details) return <p role="status">{t("Loading your tracked role…")}</p>;
  const { context, workSampleUrl, saved } = current.details;
  const contextApplied =
    applied && applied.id === id && applied.ownerId === ownerId && applied.context === context;
  return (
    <section className="panel interview-role-offer">
      <h3>{saved ? t("Practice from a saved role") : t("Practice for a tracked role")}</h3>
      {context && <p>{context}</p>}
      {saved && (
        <p className="muted">
          {t(
            "This uses the title and employer from your saved application. Practice with examples you can explain.",
          )}
        </p>
      )}
      {workSampleUrl && (
        <div className="section-block">
          <p>{t("Rehearse what you built, how you checked the result, and one trade-off.")}</p>
          <a className="text-link" href={workSampleUrl} target="_blank" rel="noopener noreferrer">
            {t("Open saved work sample")}
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </a>
        </div>
      )}
      <div className="button-row">
        {context && !contextApplied && (
          <button
            type="button"
            className="button secondary"
            disabled={disabled}
            onClick={() => {
              if (trackedRoleTarget(location.search)?.id === current.id && onApply(context))
                setApplied({ id: current.id, ownerId: current.ownerId, context });
            }}
          >
            {t("Use tracked role in interview setup")}
          </button>
        )}
        <GuardedLink
          className="button secondary"
          prefetch={false}
          href={`/applications/?application=${current.id}`}
        >
          {t("Back to tracked application")}
        </GuardedLink>
      </div>
    </section>
  );
}
