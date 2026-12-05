"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { z } from "zod";
import { useI18n } from "@/lib/i18n";
import type { Application } from "@/modules/applications/model";
import { GuardedLink } from "../ui/navigation-guard";

function trackedRoleId(search: string) {
  if (search.length > 4096) return null;
  const params = new URLSearchParams(search);
  const ids = params.getAll("application");
  if (ids.length !== 1 || params.has("job") || params.has("session")) return null;
  const id = z.uuid().safeParse(ids[0]);
  return id.success ? id.data.toLowerCase() : null;
}

type Offer = { id: string; ownerId: string; context: string | null };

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
  const id = trackedRoleId(params.toString());
  const [offer, setOffer] = useState<Offer | null>(null);
  const [applied, setApplied] = useState<Offer | null>(null);
  useEffect(() => {
    if (!id || !ownerId) return;
    let cancelled = false;
    void readApplication(id)
      .then((record) => {
        if (cancelled) return;
        const context =
          record.id === id &&
          record.ownerId === ownerId &&
          record.targetKind === "external" &&
          record.stage !== "Closed"
            ? `${record.title} · ${record.company}`
            : null;
        setOffer({ id, ownerId, context });
      })
      .catch(() => {
        if (!cancelled) setOffer({ id, ownerId, context: null });
      });
    return () => {
      cancelled = true;
    };
  }, [id, ownerId, readApplication]);

  if (!params.has("application")) return null;
  const current = offer?.id === id && offer.ownerId === ownerId ? offer : null;
  if (!id || unavailable || current?.context === null) {
    return (
      <p className="notice" role="status">
        {t("This tracked role is unavailable. You can enter interview context yourself.")}
      </p>
    );
  }
  if (!current) return <p role="status">{t("Loading your tracked role…")}</p>;
  return (
    <section className="panel interview-role-offer">
      <h3>{t("Practice for a tracked role")}</h3>
      <p>{current.context}</p>
      <div className="button-row">
        {applied !== current && (
          <button
            type="button"
            className="button secondary"
            disabled={disabled}
            onClick={() => {
              if (
                trackedRoleId(location.search) === current.id &&
                current.context &&
                onApply(current.context)
              )
                setApplied(current);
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
