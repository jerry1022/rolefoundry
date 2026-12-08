"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { msg, useI18n } from "@/lib/i18n";
import { createCatalogClient } from "@/modules/jobs/adapters/http-client";
import { localizedJobText, querySchema, type PublishedJob } from "@/modules/jobs/model";
import {
  publishedSkillRequirementIndex,
  requirementPracticeHref,
} from "@/modules/jobs/requirement-focus";
import {
  jobSearchHref,
  learningRadarHref,
  learningRadarTopicHref,
  learningRadarTopics,
  requiredSkillJobsHref,
  type LearningRadarSkill,
  type LearningRadarTopic,
} from "@/modules/jobs/search-link";
import { skillLabel } from "@/modules/skills/model";

const catalog = createCatalogClient();
const previewLimit = 3;

function relatedRoleQuery(skill: string) {
  return querySchema.parse({
    requiredSkill: skill,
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
}: {
  skill: LearningRadarSkill;
  topicalSearch?: { topic: LearningRadarTopic; label: string };
  warmupParams?: string;
  warmupHint?: string;
}) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<PublishedJob[] | "error" | null>(null);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)]);
    void catalog
      .list(relatedRoleQuery(skill), signal)
      .then(({ data }) => {
        if (!controller.signal.aborted) setResult(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult("error");
      });
    return () => controller.abort();
  }, [open, retry, skill]);
  const label = t(skillLabel(skill));

  return (
    <details
      className="panel learning-role-matches"
      onToggle={(event) => {
        const visible = event.currentTarget.open;
        if (visible) setResult(null);
        setOpen(visible);
      }}
    >
      <summary>{t("Find roles requiring {skill}", { skill: label })}</summary>
      <p className="muted">
        {t("Use an employer’s requirement to decide what to highlight in your work sample.")}
      </p>
      {warmupParams && (
        <p className="muted">
          {t(warmupHint ?? msg("Your simulated results will be available to preview in warm-up."))}
        </p>
      )}
      {result === null && <p role="status">{t("Checking recently validated roles…")}</p>}
      {result === "error" && (
        <>
          <p role="status">{t("Recently validated roles could not be loaded.")}</p>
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
      {Array.isArray(result) &&
        (result.length ? (
          <ul className="detail-list">
            {result.map((job) => {
              const index = publishedSkillRequirementIndex(job, skill, "mandatory");
              const requirement = index !== null ? job.requirements[index] : null;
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
                  {index !== null && job.sources.some((source) => !source.isDemo) && (
                    <Link
                      className="text-link"
                      href={requirementPracticeHref(job, index, warmupParams)}
                      prefetch={false}
                    >
                      {t("Practice this requirement")}
                      <span className="sr-only"> · {text.title}</span>
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p role="status">{t("No recently validated roles require this skill right now.")}</p>
        ))}
      <div className="learning-actions">
        {topicalSearch && (
          <Link
            className="button secondary"
            href={jobSearchHref({
              q: learningRadarTopics[topicalSearch.topic],
              freshness: "recent-validation",
              sort: "newest",
              limit: previewLimit,
            })}
            prefetch={false}
          >
            {t(topicalSearch.label)}
          </Link>
        )}
        {Array.isArray(result) && result.length > 0 && (
          <Link
            className="button secondary"
            href={jobSearchHref(relatedRoleQuery(skill))}
            prefetch={false}
          >
            {t("See all recently validated matches")}
          </Link>
        )}
        <Link
          className="button secondary"
          href={topicalSearch ? learningRadarTopicHref(topicalSearch.topic) : learningRadarHref(skill)}
          prefetch={false}
        >
          {topicalSearch ? t("Use this topic in job radar") : t("Use this skill in job radar")}
        </Link>
        <Link className="text-link" href={requiredSkillJobsHref(skill)} prefetch={false}>
          {t("Browse all roles requiring {skill}", { skill: label })}
        </Link>
      </div>
    </details>
  );
}
