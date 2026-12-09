"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { applicationStudyId, applicationWorkSampleId } from "@/modules/applications/record-state";
import type { ApplicationInterviewLinks } from "@/modules/applications/model";
import type { CatalogClient } from "@/modules/jobs/ports";
import type { PublishedJob } from "@/modules/jobs/model";
import {
  readApplicationStudyFocus,
  roleStudyPlanHref,
  trackedStudyPracticeHref,
} from "@/modules/learning/role-study-link";
import type { TrackedStudyProgress } from "../jobs/comparison-week";
import { InterviewerQuestions } from "../jobs/interviewer-questions";
import { RoleLearning } from "../jobs/role-learning";
import { GuardedLink as Link } from "../ui/navigation-guard";
import { ApplicationInterviewActions } from "./interview-actions";

export function TrackedRoleStudy({
  catalog,
  applicationId,
  jobId,
  workSampleUrl,
  interviewLinks,
  progress,
}: {
  catalog: Pick<CatalogClient, "find">;
  applicationId: string;
  jobId: string;
  workSampleUrl: string | null;
  interviewLinks?: ApplicationInterviewLinks;
  progress: TrackedStudyProgress;
}) {
  const { t } = useI18n();
  const section = useRef<HTMLElement>(null);
  const [role, setRole] = useState<PublishedJob | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [focus, setFocus] = useState<{ applicationId: string; skill: string } | null>(null);
  const focusSkill = focus?.applicationId === applicationId ? focus.skill : undefined;
  useEffect(() => {
    let active = true;
    void catalog.find(jobId).then(
      (job) => {
        if (!active) return;
        if (job.id === jobId) setRole(job);
        else setFailed(true);
      },
      () => {
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [attempt, catalog, jobId]);
  useEffect(() => {
    const target = readApplicationStudyFocus(applicationId, location.search, location.hash);
    setFocus(target?.skill ? { applicationId, skill: target.skill } : null);
    if (!target) return;
    section.current?.focus({ preventScroll: true });
    section.current?.scrollIntoView({ block: "start" });
  }, [applicationId]);

  return (
    <section
      className="panel"
      id={applicationStudyId}
      aria-labelledby="application-study-heading"
      ref={section}
      tabIndex={-1}
    >
      <h3 id="application-study-heading">{t("DeepLearning.AI practice for this role")}</h3>
      {role?.id === jobId ? (
        <RoleLearning
          key={`${jobId}:${focusSkill ?? ""}`}
          job={role}
          planOnly
          progress={progress}
          initialOpen={!!focusSkill}
          focusSkill={focusSkill}
        />
      ) : failed ? (
        <p role="status">
          {t("The study plan could not be loaded.")}{" "}
          <button
            type="button"
            className="button secondary"
            onClick={() => {
              setFailed(false);
              setAttempt((value) => value + 1);
            }}
          >
            {t("Try again")}
          </button>
        </p>
      ) : (
        <p role="status">{t("Loading the current public role…")}</p>
      )}
      {role?.id === jobId && role.sources.some((source) => !source.isDemo) && (
        <InterviewerQuestions key={role.versionId} job={role} />
      )}
      <div className="button-row">
        <ApplicationInterviewActions links={interviewLinks} />
        {workSampleUrl && (
          <a className="text-link" href={workSampleUrl} target="_blank" rel="noopener noreferrer">
            {t("Open practice work sample")}
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </a>
        )}
        <a className="text-link" href={`#${applicationWorkSampleId}`}>
          {workSampleUrl ? t("Edit work sample link") : t("Add a work sample link")}
        </a>
        <Link
          className="button secondary"
          prefetch={false}
          href={`/interviews/?job=${jobId}&fromApplication=${applicationId}`}
        >
          {t("Mock interview for this role")}
        </Link>
        <Link className="text-link" prefetch={false} href={roleStudyPlanHref(jobId)}>
          {t("Open this role’s study plan")}
        </Link>
        <Link
          className="text-link"
          prefetch={false}
          href={trackedStudyPracticeHref(`/warmup/?job=${jobId}`, applicationId)}
        >
          {t("Practice for this role")}
        </Link>
      </div>
    </section>
  );
}
