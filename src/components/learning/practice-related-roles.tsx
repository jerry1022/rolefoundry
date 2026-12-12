"use client";

import "./practice-related-roles.css";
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
import { hasUsablePublicSource, preferredOpeningSource } from "@/modules/jobs/source-checks";
import { requirementMatchesCourseTopic } from "@/modules/learning/role-resources";
import { skillLabel } from "@/modules/skills/model";
import { OpeningStatus } from "../jobs/opening-status";
import { useOpeningChecks } from "../jobs/use-opening-checks";
import { GuardedLink as Link } from "../ui/navigation-guard";

const catalog = createCatalogClient();
const previewLimit = 3;
type PracticeFilters = Partial<Pick<JobQuery, "requiredSkill" | "q" | "location">>;

type RolePreview = {
  asOf: number;
  required: PublishedJob[] | null;
  related?: PublishedJob[] | null;
};

function matchingTopicRequirement(job: PublishedJob, topic?: string) {
  return topic
    ? job.requirements.findIndex(
        (entry) => entry.priority === "mandatory" && requirementMatchesCourseTopic(entry, topic),
      )
    : -1;
}

function practiceRoleQuery(filters: PracticeFilters, broader = false) {
  return querySchema.parse({
    ...filters,
    freshness: broader ? undefined : "recent-validation",
    sort: "newest",
    limit: broader ? 12 : previewLimit,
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
  const [scope, setScope] = useState<"initial" | "all" | "recent">("initial");
  const broader = scope === "all";
  const checks = useOpeningChecks();
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<RolePreview | null>(null);
  const topicTerm = topicalSearch && learningRadarTopics[topicalSearch.topic];
  const location = jobSearchLocation(jobLocation);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)]);
    const lookup = async (filters: PracticeFilters) => {
      const { data } = await catalog.list(practiceRoleQuery(filters, broader), signal);
      const now = Date.now();
      return broader ? data.filter((job) => hasUsablePublicSource(job, now)) : data;
    };
    void Promise.allSettled([
      lookup({ requiredSkill: skill, location }),
      topicTerm ? lookup({ q: topicTerm, location }) : undefined,
    ]).then(([required, related]) => {
      if (!controller.signal.aborted)
        setResult({
          asOf: Date.now(),
          required: required.status === "fulfilled" ? required.value : null,
          related: related.status === "fulfilled" ? related.value : null,
        });
    });
    return () => controller.abort();
  }, [open, retry, skill, topicTerm, location, broader]);
  const label = t(skillLabel(skill));
  const requiredJobs = result?.required ?? [];
  const relatedJobs = result?.related ?? [];
  const required = requiredJobs.length > 0;
  const related = !broader && Array.isArray(result?.related) && !required;
  const requiredFailed = result?.required === null;
  const relatedFailed = result?.related === null;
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
      practiceRoleQuery(
        topicTerm ? { q: topicTerm, location } : { requiredSkill: skill, location },
      ),
    );

  return (
    <details
      className="panel learning-role-matches"
      onToggle={(event) => {
        const visible = event.currentTarget.open;
        if (visible) {
          setResult(null);
          setScope("initial");
        }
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
      {result === null && (
        <p role="status">
          {broader ? t("Loading published roles…") : t("Checking recently validated roles…")}
        </p>
      )}
      {(scope !== "initial" || (result && !roles.length && !requiredFailed && !relatedFailed)) && (
        <div className="learning-actions">
          <button
            type="button"
            className="button secondary"
            onClick={() => {
              setResult(null);
              setScope(broader ? "recent" : "all");
            }}
          >
            {broader
              ? t("Return to recently verified roles")
              : t("Include roles without recent verification")}
          </button>
        </div>
      )}
      {broader && result && (roles.length > 0 || (!requiredFailed && !relatedFailed)) && (
        <p role="status" className="muted">
          {roles.length
            ? t("Use these requirements for practice. Check the original posting before applying.")
            : t("No related public roles were found for this practice.")}
        </p>
      )}
      {result && !broader && !requiredFailed && !required && (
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
      {(requiredFailed || relatedFailed) && (
        <>
          {requiredFailed && (
            <p role="status">
              {broader
                ? t("Related job results could not be loaded.")
                : t("Recently validated roles could not be loaded.")}
            </p>
          )}
          {relatedFailed && !(broader && requiredFailed) && (
            <p role="status">{t("Related job results could not be loaded.")}</p>
          )}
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
        <ul className="practice-role-list" role="list">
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
            const opening =
              result && hasUsablePublicSource(job, result.asOf)
                ? preferredOpeningSource(job.sources, result.asOf)
                : undefined;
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
                {opening && (
                  <OpeningStatus
                    job={job}
                    checks={checks}
                    sourceId={opening.id}
                    search={practiceRoleQuery({ location }, broader)}
                  />
                )}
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
              practiceRoleQuery({ q: learningRadarTopics[topicalSearch.topic], location }, broader),
            )}
            prefetch={false}
          >
            {broader ? t("Browse all roles for this topic") : t(topicalSearch.label)}
          </Link>
        )}
        {required && !broader && (
          <Link
            className="button secondary"
            href={jobSearchHref(practiceRoleQuery({ requiredSkill: skill, location }))}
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
