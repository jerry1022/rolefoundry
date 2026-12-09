"use client";

import { useEffect, useState } from "react";
import { msg, useI18n } from "@/lib/i18n";
import { createCatalogClient } from "@/modules/jobs/adapters/http-client";
import {
  localizedJobText,
  querySchema,
  type JobQuery,
  type PublishedJob,
} from "@/modules/jobs/model";
import {
  publishedSkillRequirementIndex,
  requirementPracticeHref,
} from "@/modules/jobs/requirement-focus";
import {
  jobSearchHref,
  jobSearchLocation,
  learningRadarHref,
  learningRadarTopicHref,
  learningRadarTopics,
  radarSearchHref,
  requiredSkillJobsHref,
  type LearningRadarSkill,
  type LearningRadarTopic,
} from "@/modules/jobs/search-link";
import { requirementMatchesCourseTopic } from "@/modules/learning/role-resources";
import { skillLabel } from "@/modules/skills/model";
import { GuardedLink as Link } from "../ui/navigation-guard";

const catalog = createCatalogClient();
const previewLimit = 3;

type RolePreview = {
  required: PublishedJob[];
  related?: PublishedJob[];
  failed?: "required" | "related";
};

function matchingTopicRequirement(job: PublishedJob, topic?: string) {
  return topic
    ? job.requirements.findIndex(
        (entry) => entry.priority === "mandatory" && requirementMatchesCourseTopic(entry, topic),
      )
    : -1;
}

function recentRoleQuery(filters: Partial<Pick<JobQuery, "requiredSkill" | "q" | "location">>) {
  return querySchema.parse({
    ...filters,
    freshness: "recent-validation",
    sort: "newest",
    limit: previewLimit,
  });
}

export function PracticeRelatedRoles({
  skill,
  topicalSearch,
  warmupParams,
  warmupHint,
  topicWarmupParams,
  jobLocation,
  heading,
}: {
  skill: LearningRadarSkill;
  topicalSearch?: { topic: LearningRadarTopic; label: string; requirementTopic: string };
  warmupParams?: string;
  warmupHint?: string;
  topicWarmupParams?: string;
  jobLocation?: string;
  heading?: string;
}) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<RolePreview | null>(null);
  const topicTerm = topicalSearch && learningRadarTopics[topicalSearch.topic];
  const location = jobSearchLocation(jobLocation);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)]);
    async function load(): Promise<RolePreview> {
      const required = await catalog.list(
        recentRoleQuery({ requiredSkill: skill, location }),
        signal,
      );
      if (!topicTerm) return { required: required.data };
      try {
        const related = await catalog.list(recentRoleQuery({ q: topicTerm, location }), signal);
        return { required: required.data, related: related.data };
      } catch {
        return { required: required.data, failed: "related" };
      }
    }
    void load().then(
      (preview) => {
        if (!controller.signal.aborted) setResult(preview);
      },
      () => {
        if (!controller.signal.aborted) setResult({ required: [], failed: "required" });
      },
    );
    return () => controller.abort();
  }, [open, retry, skill, topicTerm, location]);
  const label = t(skillLabel(skill));
  const requiredJobs = result?.required ?? [];
  const relatedJobs = result?.related ?? [];
  const required = requiredJobs.length > 0;
  const related = result?.related !== undefined && !required;
  const exact = new Map(
    [...requiredJobs, ...relatedJobs].flatMap((job) =>
      matchingTopicRequirement(job, topicalSearch?.requirementTopic) >= 0 ? [[job.id, job]] : [],
    ),
  );
  const roles = [
    ...exact.values(),
    ...(required ? requiredJobs : relatedJobs).filter((job) => !exact.has(job.id)),
  ].slice(0, previewLimit);
  const radarHref = topicalSearch
    ? learningRadarTopicHref(topicalSearch.topic)
    : learningRadarHref(skill);
  const scopedRadarHref =
    location &&
    radarSearchHref(
      recentRoleQuery(topicTerm ? { q: topicTerm, location } : { requiredSkill: skill, location }),
    );

  return (
    <details
      className="panel learning-role-matches"
      onToggle={(event) => {
        const visible = event.currentTarget.open;
        if (visible) setResult(null);
        setOpen(visible);
      }}
    >
      <summary>
        {heading ? t(heading) : t("Find roles requiring {skill}", { skill: label })}
      </summary>
      <p className="muted">
        {t("Use an employer’s requirement to decide what to highlight in your work sample.")}
      </p>
      {warmupParams && (
        <p className="muted">
          {t(warmupHint ?? msg("Your simulated results will be available to preview in warm-up."))}
        </p>
      )}
      {topicWarmupParams && (
        <p className="muted">
          {t("Start a fresh rehearsal for the selected requirement in a new tab.")}
        </p>
      )}
      {result === null && <p role="status">{t("Checking recently validated roles…")}</p>}
      {result && result.failed !== "required" && !required && (
        <p role="status">
          {topicTerm
            ? t("No recently validated roles are tagged with this skill as a requirement.")
            : t("No recently validated roles require this skill right now.")}
        </p>
      )}
      {related && (
        <p className="muted">
          {roles.length
            ? t("Related results from the public job search")
            : t("No recent related job results were found.")}
        </p>
      )}
      {exact.size > 0 && (
        <p className="muted">{t("Requirements matching this practice topic appear first.")}</p>
      )}
      {result?.failed && (
        <>
          <p role="status">
            {result.failed === "related"
              ? t("Related job results could not be loaded.")
              : t("Recently validated roles could not be loaded.")}
          </p>
          <button
            type="button"
            className="button secondary"
            onClick={() => {
              setResult(null);
              setRetry((count) => count + 1);
            }}
          >
            {t("Try again")}
          </button>
        </>
      )}
      {roles.length > 0 && (
        <ul className="detail-list">
          {roles.map((job) => {
            const topicIndex = matchingTopicRequirement(job, topicalSearch?.requirementTopic);
            const index =
              topicIndex >= 0
                ? topicIndex
                : required
                  ? (publishedSkillRequirementIndex(job, skill, "mandatory") ?? -1)
                  : -1;
            const requirement = job.requirements[index];
            const text = localizedJobText(job, locale);
            return (
              <li key={job.id}>
                <Link
                  className="text-link"
                  href={`/roles/${job.id}/`}
                  prefetch={false}
                  lang={text.lang}
                >
                  {text.title}
                </Link>
                <div className="muted">
                  {job.company} · {job.location || t("Location not specified")}
                </div>
                {requirement && <p lang="en">{requirement.text}</p>}
                {requirement && job.sources.some((source) => !source.isDemo) && (
                  <Link
                    className="text-link"
                    href={requirementPracticeHref(
                      job,
                      index,
                      topicIndex >= 0 ? (topicWarmupParams ?? warmupParams) : warmupParams,
                    )}
                    prefetch={false}
                    target={topicWarmupParams ? "_blank" : undefined}
                    rel={topicWarmupParams ? "noopener noreferrer" : undefined}
                  >
                    {t("Practice this requirement")}
                    <span className="sr-only"> · {text.title}</span>
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div className="learning-actions">
        {topicalSearch && (
          <Link
            className="button secondary"
            href={jobSearchHref(
              recentRoleQuery({ q: learningRadarTopics[topicalSearch.topic], location }),
            )}
            prefetch={false}
          >
            {t(topicalSearch.label)}
          </Link>
        )}
        {required && (
          <Link
            className="button secondary"
            href={jobSearchHref(recentRoleQuery({ requiredSkill: skill, location }))}
            prefetch={false}
          >
            {t("See all recently validated matches")}
          </Link>
        )}
        <Link className="button secondary" href={scopedRadarHref || radarHref} prefetch={false}>
          {topicalSearch ? t("Use this topic in job radar") : t("Use this skill in job radar")}
        </Link>
        <Link className="text-link" href={requiredSkillJobsHref(skill, location)} prefetch={false}>
          {t("Browse all roles requiring {skill}", { skill: label })}
        </Link>
      </div>
    </details>
  );
}
