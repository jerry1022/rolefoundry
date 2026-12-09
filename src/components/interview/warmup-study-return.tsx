"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useI18n } from "@/lib/i18n";
import { applicationSchema, type Application } from "@/modules/applications/model";
import { createApplicationClient } from "@/modules/applications/adapters/http-client";
import { applicationStudyId, applicationWorkSampleId } from "@/modules/applications/record-state";
import { studyExerciseParam } from "@/modules/learning/role-study-link";
import { preparationTrackerTarget } from "@/modules/outcomes/job-draft";
import { createBrowserTransport } from "@/modules/platform/browser-http";
import { GuardedLink } from "../ui/navigation-guard";

const request = createBrowserTransport();
const applications = createApplicationClient();

export function WarmupStudyReturn({
  jobId,
  exerciseKey,
  requirement,
}: {
  jobId: string;
  exerciseKey?: string;
  requirement?: { versionId: string; index: number };
}) {
  const { t } = useI18n();
  const params = useSearchParams();
  const requested = params.has("fromApplication");
  const target = preparationTrackerTarget(params.toString());
  const applicationId = target?.jobId === jobId ? target.id : null;
  const [lookup, setLookup] = useState<{
    applicationId: string;
    jobId: string;
    application: Application | null;
  }>();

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
            application:
              application.id === id &&
              application.targetKind === "catalog" &&
              application.jobId === jobId
                ? application
                : null,
          });
        })
        .catch(() => {
          if (!controller.signal.aborted)
            setLookup({ applicationId: id, jobId, application: null });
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

  function mockInterview(trackedApplicationId?: string) {
    if (!requirement) return null;
    const search = new URLSearchParams({
      job: jobId,
      version: requirement.versionId,
      requirement: String(requirement.index),
    });
    if (trackedApplicationId) search.set("fromApplication", trackedApplicationId);
    return (
      <GuardedLink className="text-link" href={`/interviews/?${search}`} prefetch={false}>
        {t("Mock interview for this requirement")}
      </GuardedLink>
    );
  }

  if (!requested)
    return (
      <>
        {mockInterview()}
        <GuardedLink className="text-link" href={`/applications/?job=${jobId}`} prefetch={false}>
          {t("Open in application tracker")}
        </GuardedLink>
      </>
    );

  const current = lookup?.applicationId === applicationId && lookup.jobId === jobId ? lookup : null;
  if (!applicationId || current?.application === null)
    return (
      <span className="muted" role="status">
        {t("This tracked application is unavailable. You can keep practicing here.")}
      </span>
    );
  if (!current) return <span role="status">{t("Loading your tracked role…")}</span>;

  const application = current.application;
  const requestedExercises = params.getAll(studyExerciseParam);
  return (
    <>
      {application.available && application.stage !== "Closed" && mockInterview(applicationId)}
      {exerciseKey &&
        requestedExercises.length === 1 &&
        requestedExercises[0] === exerciseKey &&
        application.available &&
        application.stage !== "Closed" &&
        application.studyProgress && (
          <WarmupStudyCompletion
            key={`${application.ownerId}:${applicationId}:${exerciseKey}`}
            application={application}
            exerciseKey={exerciseKey}
          />
        )}
      <WarmupApplicationActions applicationId={applicationId} returnToStudy />
    </>
  );
}

function WarmupStudyCompletion({
  application,
  exerciseKey,
}: {
  application: Application;
  exerciseKey: string;
}) {
  const { t } = useI18n();
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  if (state === "saved" || application.studyProgress?.completedExercises.includes(exerciseKey))
    return <span role="status">{t("Exercise complete")}</span>;
  async function save() {
    setState("saving");
    try {
      const result = await applications.updateStudy(application.id, {
        exerciseKey,
        completed: true,
      });
      setState(
        result.id === application.id &&
          result.ownerId === application.ownerId &&
          result.studyProgress?.completedExercises.includes(exerciseKey)
          ? "saved"
          : "error",
      );
    } catch {
      setState("error");
    }
  }
  return (
    <>
      <button
        type="button"
        className="button secondary"
        disabled={state === "saving"}
        onClick={() => void save()}
      >
        {t("Mark exercise complete")}
      </button>
      {state === "error" && <span role="alert">{t("The study progress could not be saved.")}</span>}
    </>
  );
}

export function WarmupApplicationActions({
  applicationId,
  returnToStudy = false,
  showWorkSampleAction = true,
}: {
  applicationId: string;
  returnToStudy?: boolean;
  showWorkSampleAction?: boolean;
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
      {showWorkSampleAction && (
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
      )}
    </>
  );
}
