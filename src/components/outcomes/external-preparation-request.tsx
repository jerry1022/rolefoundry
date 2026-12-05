"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import type { ApplicationClient } from "@/modules/applications/ports";
import { preparationApplicationId } from "@/modules/outcomes/job-draft";

export type LinkedExternalRole =
  | { status: "loading" | "error" }
  | { status: "ready"; ownerId: string; id: string; title: string; company: string };

export function ExternalPreparationRequest({
  applications,
  ownerId,
  unavailable,
  onChange,
}: {
  applications: Pick<ApplicationClient, "find">;
  ownerId: string | null;
  unavailable: boolean;
  onChange: (value: LinkedExternalRole | null) => void;
}) {
  const search = useSearchParams().toString();
  useEffect(() => {
    if (!new URLSearchParams(search).has("application")) {
      onChange(null);
      return;
    }
    const id = preparationApplicationId(search);
    if (!id || unavailable) {
      onChange({ status: "error" });
      return;
    }
    onChange({ status: "loading" });
    if (!ownerId) return;
    let cancelled = false;
    void applications
      .find(id)
      .then((record) => {
        if (cancelled) return;
        onChange(
          record.ownerId === ownerId &&
            record.id === id &&
            record.targetKind === "external" &&
            record.stage !== "Closed"
            ? { status: "ready", ownerId, id, title: record.title, company: record.company }
            : { status: "error" },
        );
      })
      .catch(() => {
        if (!cancelled) onChange({ status: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [applications, ownerId, unavailable, search, onChange]);
  return null;
}
