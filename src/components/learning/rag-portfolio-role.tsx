"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { createCatalogClient } from "@/modules/jobs/adapters/http-client";
import { localizedJobText, type PublishedJob } from "@/modules/jobs/model";
import {
  publishedRequirementIndex,
  requirementPracticeHref,
} from "@/modules/jobs/requirement-focus";
import { isRagProjectRequirement, ragPortfolioRoleId } from "@/modules/learning/rag-portfolio-path";
import { roleStudyPlanId } from "@/modules/learning/role-study-link";
import { GuardedLink as Link } from "../ui/navigation-guard";

const catalog = createCatalogClient();

export function RagPortfolioRole() {
  const params = useSearchParams();
  const query = params.toString();
  const jobId = ragPortfolioRoleId(new URLSearchParams(query));
  return jobId ? <RoleContext key={query} jobId={jobId} query={query} /> : null;
}

function RoleContext({ jobId, query }: { jobId: string; query: string }) {
  const { t, locale } = useI18n();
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
            isRagProjectRequirement(job.requirements[index])
            ? { job, index }
            : null,
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) setRole(null);
      });
    return () => controller.abort();
  }, [jobId, query]);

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
    <section className="panel learning-career-track" aria-labelledby="rag-role-heading">
      <h2 id="rag-role-heading">{t("Prepare for this job requirement")}</h2>
      <p>
        <strong lang={lang}>{title}</strong> · {job.company}
      </p>
      <blockquote className="role-learning-requirement">{job.requirements[index].text}</blockquote>
      <p>{t("After the benchmark, rehearse how your results address this requirement.")}</p>
      <div className="role-learning-actions">
        <Link
          className="button secondary"
          href={requirementPracticeHref(job, index)}
          prefetch={false}
        >
          {t("Practice this requirement")}
        </Link>
        <Link className="text-link" href={`/roles/${job.id}/#${roleStudyPlanId}`} prefetch={false}>
          {t("Return to this role")}
        </Link>
      </div>
    </section>
  );
}
