"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useI18n } from "@/lib/i18n";
import { applicationSchema, uuid } from "@/modules/applications/model";
import { createBrowserTransport } from "@/modules/platform/browser-http";
import { GuardedLink } from "../ui/navigation-guard";

const request = createBrowserTransport();
type Offer = { id: string; role: { title: string; company: string } | null };

export function WarmupTrackedRole() {
  const { t } = useI18n();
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
            record.id === applicationId &&
            record.targetKind === "external" &&
            record.stage !== "Closed"
              ? { title: record.title, company: record.company }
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

  if (!params.has("application")) return null;
  const current = offer?.id === id ? offer : null;
  if (!id || current?.role === null)
    return (
      <p className="notice" role="status">
        {t("This tracked role is unavailable. You can still practice with the questions below.")}
      </p>
    );
  if (!current) return <p role="status">{t("Loading your tracked role…")}</p>;
  return (
    <section className="panel warmup-role-context" aria-label={t("Practice for a tracked role")}>
      <h2>{t("Practice for a tracked role")}</h2>
      <p>
        {current.role?.title} · {current.role?.company}
      </p>
      <p>
        {t(
          "Choose a requirement from the original listing. Use an example below that shows how you have met it.",
        )}
      </p>
      <GuardedLink className="text-link" prefetch={false} href={`/applications/?application=${id}`}>
        {t("Back to tracked application")}
      </GuardedLink>
    </section>
  );
}
