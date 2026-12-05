"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import type { Application } from "@/modules/applications/model";
import { hasTrackedRoleStudy } from "@/modules/applications/record-state";
import type { ApplicationClient } from "@/modules/applications/ports";
import { preparationApplicationId, preparationTrackerTarget } from "@/modules/outcomes/job-draft";

type TrackedPreparationRecord = Pick<Application, "ownerId" | "id" | "resume" | "workSampleUrl"> & {
  status: "ready";
};
export type TrackedPreparation =
  | { kind: "external"; status: "loading" | "error" }
  | (TrackedPreparationRecord & { kind: "external"; title: string; company: string })
  | (TrackedPreparationRecord & { kind: "catalog"; canStudy: boolean });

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
    const applicationId = id;
    let generation = 0;
    function lookup() {
      const stamp = ++generation;
      if (document.hidden) return;
      void applications
        .find(applicationId)
        .then((record) => {
          if (stamp !== generation) return;
          if (record.ownerId !== ownerId || record.id !== applicationId) {
            onChange(error);
            return;
          }
          const context = {
            status: "ready" as const,
            ownerId: record.ownerId,
            id: record.id,
            resume: record.resume,
            workSampleUrl: record.workSampleUrl,
          };
          if (external && record.targetKind === "external" && record.stage !== "Closed") {
            onChange({
              ...context,
              kind: "external",
              title: record.title,
              company: record.company,
            });
          } else if (
            catalogTarget &&
            record.targetKind === "catalog" &&
            record.jobId === catalogTarget.jobId
          ) {
            onChange({
              ...context,
              kind: "catalog",
              canStudy: hasTrackedRoleStudy(record),
            });
          } else {
            onChange(error);
          }
        })
        .catch(() => {
          if (stamp === generation) onChange(error);
        });
    }
    lookup();
    window.addEventListener("focus", lookup);
    document.addEventListener("visibilitychange", lookup);
    return () => {
      generation++;
      window.removeEventListener("focus", lookup);
      document.removeEventListener("visibilitychange", lookup);
    };
  }, [applications, ownerId, unavailable, search, onChange]);
  return null;
}
