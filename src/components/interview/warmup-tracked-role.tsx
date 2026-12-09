"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useI18n } from "@/lib/i18n";
import { applicationSchema, uuid, type Application } from "@/modules/applications/model";
import { canPracticeWithSavedRole } from "@/modules/applications/record-state";
import { createBrowserTransport } from "@/modules/platform/browser-http";
import { WarmupApplicationActions } from "./warmup-study-return";

const request = createBrowserTransport();
type Offer = {
  id: string;
  role: Pick<Application, "title" | "company" | "targetKind" | "stage" | "ownerId"> | null;
};

export function useWarmupTrackedRole() {
  const params = useSearchParams();
  const parsed = uuid.safeParse(params.get("application"));
  const id =
    parsed.success && params.size === 1 && process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true"
      ? parsed.data.toLowerCase()
      : null;
  const [offer, setOffer] = useState<Offer | null>(null);
  useEffect(() => {
    if (!id) return;
    const applicationId = id;
    let active: AbortController | undefined;
    function lookup() {
      active?.abort();
      setOffer(null);
      if (document.hidden) return;
      const controller = new AbortController();
      active = controller;
      void request(`applications/${encodeURIComponent(applicationId)}`, {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      })
        .then(({ data }) => {
          if (controller.signal.aborted) return;
          const record = applicationSchema.parse(data);
          const role =
            record.id === applicationId && canPracticeWithSavedRole(record)
              ? {
                  title: record.title,
                  company: record.company,
                  targetKind: record.targetKind,
                  stage: record.stage,
                  ownerId: record.ownerId,
                }
              : null;
          setOffer({ id: applicationId, role });
        })
        .catch(() => {
          if (!controller.signal.aborted) setOffer({ id: applicationId, role: null });
        });
    }
    lookup();
    window.addEventListener("focus", lookup);
    document.addEventListener("visibilitychange", lookup);
    return () => {
      active?.abort();
      window.removeEventListener("focus", lookup);
      document.removeEventListener("visibilitychange", lookup);
    };
  }, [id]);

  return { requested: params.has("application"), id, current: offer?.id === id ? offer : null };
}

export function WarmupTrackedRole({
  state: { requested, id, current },
  requirement,
  onRequirementChange,
}: {
  state: ReturnType<typeof useWarmupTrackedRole>;
  requirement: string;
  onRequirementChange: (text: string) => void;
}) {
  const { t } = useI18n();
  if (!requested) return null;
  if (!id || current?.role === null)
    return (
      <p className="notice" role="status">
        {t("This tracked role is unavailable. You can still practice with the questions below.")}
      </p>
    );
  if (!current) return <p role="status">{t("Loading your tracked role…")}</p>;
  const saved = current.role.targetKind === "catalog";
  const heading = saved ? t("Practice from a saved role") : t("Practice for a tracked role");
  return (
    <section className="panel warmup-role-context" aria-label={heading}>
      <h2>{heading}</h2>
      <p>
        {current.role.title} · {current.role.company}
      </p>
      <label>
        {t("Requirement to practice (optional)")}
        <textarea
          aria-label={t("Requirement to practice (optional)")}
          autoComplete="off"
          rows={2}
          maxLength={600}
          value={requirement}
          onChange={(event) => onRequirementChange(event.target.value)}
        />
      </label>
      <p className="muted">
        {t(
          "Add one requirement from the listing or interview invitation. It stays in this tab and appears in your downloads.",
        )}
      </p>
      <p>
        {saved
          ? t(
              "This uses the title and employer from your saved application. Practice with examples you can explain.",
            )
          : t(
              "Choose a requirement from the original listing. Use an example below that shows how you have met it.",
            )}
      </p>
      <div className="button-row">
        <WarmupApplicationActions
          applicationId={id}
          showWorkSampleAction={current.role.stage !== "Closed"}
        />
      </div>
    </section>
  );
}
