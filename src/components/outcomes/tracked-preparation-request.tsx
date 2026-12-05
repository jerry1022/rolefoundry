"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import type { Application } from "@/modules/applications/model";
import type { ApplicationClient } from "@/modules/applications/ports";
import { preparationApplicationId, preparationTrackerTarget } from "@/modules/outcomes/job-draft";

export type TrackedPreparation =
  | { kind: "external"; status: "loading" | "error" }
  | {
      kind: "external";
      status: "ready";
      ownerId: string;
      id: string;
      title: string;
      company: string;
      resume: Application["resume"];
    }
  | {
      kind: "catalog";
      status: "ready";
      ownerId: string;
      id: string;
      resume: Application["resume"];
    };

export function TrackedPreparationRequest({
  applications,
  ownerId,
  unavailable,
  onChange,
}: {
  applications: Pick<ApplicationClient, "find">;
  ownerId: string | null;
  unavailable: boolean;
  onChange: (value: TrackedPreparation | null) => void;
}) {
  const search = useSearchParams().toString();
  useEffect(() => {
    const params = new URLSearchParams(search);
    const external = params.has("application");
    const catalogTarget = preparationTrackerTarget(search);
    const id = external ? preparationApplicationId(search) : catalogTarget?.id;
    const error = external ? ({ kind: "external", status: "error" } as const) : null;
    if (!id || unavailable) {
      onChange(error);
      return;
    }
    onChange(external ? { kind: "external", status: "loading" } : null);
    if (!ownerId) return;
    let cancelled = false;
    void applications
      .find(id)
      .then((record) => {
        if (cancelled) return;
        if (record.ownerId !== ownerId || record.id !== id) {
          onChange(error);
          return;
        }
        if (external && record.targetKind === "external" && record.stage !== "Closed") {
          onChange({
            kind: "external",
            status: "ready",
            ownerId,
            id,
            title: record.title,
            company: record.company,
            resume: record.resume,
          });
        } else if (
          catalogTarget &&
          record.targetKind === "catalog" &&
          record.jobId === catalogTarget.jobId
        ) {
          onChange({ kind: "catalog", status: "ready", ownerId, id, resume: record.resume });
        } else {
          onChange(error);
        }
      })
      .catch(() => {
        if (!cancelled) onChange(error);
      });
    return () => {
      cancelled = true;
    };
  }, [applications, ownerId, unavailable, search, onChange]);
  return null;
}
