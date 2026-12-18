"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useId, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { createCatalogClient } from "@/modules/jobs/adapters/http-client";
import { localizedJobText, type PublishedJob } from "@/modules/jobs/model";
import {
  publishedRequirementIndex,
  requirementPracticeHref,
  requirementTargetJobId,
} from "@/modules/jobs/requirement-focus";
import { isRagProjectRequirement } from "@/modules/learning/rag-portfolio-path";
import { requirementMatchesCourseTopic } from "@/modules/learning/role-resources";
import { roleStudyPlanId } from "@/modules/learning/role-study-link";
import { ProjectChecklistLink } from "../jobs/practice-checklist";
import { GuardedLink as Link } from "../ui/navigation-guard";

const catalog = createCatalogClient();

type ProjectTopic =
  | "rag"
  | "agent-evaluation"
  | "data-engineering"
  | "recommendation-systems"
  | "production-ml-monitoring"
  | "llm-regression-testing"
  | "ai-product-pilot"
  | "prompt-benchmark"
  | "vllm";

type PracticeRoleOptions = { topic: ProjectTopic; warmupParams?: string; showWarmup?: boolean };

export function PracticeRoleRequirement(props: PracticeRoleOptions) {
  return (
    <Suspense fallback={null}>
      <LinkedRequirement {...props} />
    </Suspense>
  );
}

function LinkedRequirement({ topic, warmupParams, showWarmup }: PracticeRoleOptions) {
  const params = useSearchParams();
  const jobId = requirementTargetJobId(params);
  const query = params.toString();
  return jobId ? (
    <RoleContext
      key={`${topic}:${query}`}
      jobId={jobId}
      query={query}
      topic={topic}
      warmupParams={warmupParams}
      showWarmup={showWarmup}
    />
  ) : null;
}

function RoleContext({
  jobId,
  query,
  topic,
  warmupParams,
  showWarmup = true,
}: PracticeRoleOptions & {
  jobId: string;
  query: string;
}) {
  const { t, locale } = useI18n();
  const heading = useId();
  const [role, setRole] = useState<{ job: PublishedJob; index: number } | null>();
  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)]);
    void catalog
      .find(jobId, signal)
      .then((job) => {
        if (controller.signal.aborted) return;
        const index = publishedRequirementIndex(new URLSearchParams(query), job);
        setRole(
          job.id === jobId &&
            job.sources.some((source) => !source.isDemo) &&
            index !== null &&
            (topic === "rag"
              ? isRagProjectRequirement(job.requirements[index])
              : requirementMatchesCourseTopic(job.requirements[index], topic))
            ? { job, index }
            : null,
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) setRole(null);
      });
    return () => controller.abort();
  }, [jobId, query, topic]);

  if (role === undefined) return null;
  if (!role) {
    return (
      <p className="muted">
        {t(
          "This job requirement is no longer available for the project. You can still use the worksheet.",
        )}
      </p>
    );
  }
  const { job, index } = role;
  const { title, lang } = localizedJobText(job, locale);
  return (
    <section className="panel learning-career-track" aria-labelledby={heading}>
      <h2 id={heading}>{t("Prepare for this job requirement")}</h2>
      <p>
        <strong lang={lang}>{title}</strong> · {job.company}
      </p>
      <blockquote className="role-learning-requirement">{job.requirements[index].text}</blockquote>
      <p>{t("Use your exercise results to rehearse how you would meet this requirement.")}</p>
      <div className="role-learning-actions">
        {showWarmup && (
          <Link
            className="button secondary"
            href={requirementPracticeHref(job, index, warmupParams)}
            prefetch={false}
          >
            {t("Practice this requirement")}
          </Link>
        )}
        <Link className="text-link" href={`/roles/${job.id}/#${roleStudyPlanId}`} prefetch={false}>
          {t("Return to this role")}
        </Link>
        <ProjectChecklistLink id={job.id} versionId={job.versionId} index={index} />
      </div>
    </section>
  );
}
