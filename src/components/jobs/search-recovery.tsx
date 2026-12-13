"use client";

import Link from "next/link";
import "./search-recovery.css";
import {
  publicRoleRequirementHref,
  requirementPracticeHref,
} from "@/modules/jobs/requirement-focus";
import { getCareerPath } from "@/modules/jobs/specializations";
import { OpeningStatus } from "./opening-status";
import { catalogOpeningSource } from "@/modules/jobs/source-checks";
import { useEffect, useState } from "react";
import { msg, useI18n } from "@/lib/i18n";
import { createCatalogClient } from "@/modules/jobs/adapters/http-client";
import { localizedJobText, type JobQuery } from "@/modules/jobs/model";
import type { CatalogClient } from "@/modules/jobs/ports";
import { jobSearchHref } from "@/modules/jobs/search-link";
import { suggestJobSearch, type JobSearchSuggestion } from "@/modules/jobs/search-recovery";
import { labelsForLocale, skillLabel } from "@/modules/skills/model";

const catalogClient = createCatalogClient();
const relaxedLabels = {
  level: msg("Remove the experience level filter"),
  q: msg("Remove the keyword filter"),
  specialization: msg("Remove the career path filter"),
  track: msg("Remove the track filter"),
  location: msg("Remove the location filter"),
  workplace: msg("Remove the workplace filter"),
};
export function SearchRecovery({
  catalog = catalogClient,
  query,
  missing,
  onApply,
}: {
  catalog?: CatalogClient;
  query?: JobQuery;
  missing?: ReadonlySet<string>;
  onApply?: (query: JobQuery) => void;
}) {
  const { t, locale } = useI18n();
  const [suggestion, setSuggestion] = useState<(JobSearchSuggestion & { asOf: number }) | null>(
    null,
  );
  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(async () => {
      if (controller.signal.aborted) return;
      const result = await suggestJobSearch(catalog, query, controller.signal, missing);
      if (!controller.signal.aborted) setSuggestion(result && { ...result, asOf: Date.now() });
    });
    return () => controller.abort();
  }, [catalog, query, missing]);
  if (!suggestion) return null;
  const { jobs } = suggestion;
  const Heading = query ? "h3" : "h2";
  let heading = msg("Recently verified roles across the catalog");
  let action = msg("Browse verified roles");
  if (query?.requiredSkill || query?.preferredSkill)
    heading = msg("Recently verified roles matching the selected skill");
  if (suggestion.kind === "relaxed") {
    heading = relaxedLabels[suggestion.filter];
    action = msg("Search with this change");
  }
  if (suggestion.kind === "related-path") {
    heading = msg("Related work in other career paths");
    action = msg("Browse all roles without the career path filter");
  }
  if (suggestion.kind === "preferred-skill") {
    heading = msg("Roles listing this skill as a plus");
    action = msg("Search roles with this preferred skill");
  }
  if (suggestion.kind === "structured") {
    heading = msg("Matches using your search terms as filters");
    action = msg("Search with this change");
  }
  if (suggestion.kind === "topic") {
    heading = msg("Openings found with a related English term");
    action = msg("Search with this change");
  }
  if (suggestion.kind === "keyword") {
    heading = msg("Search with one fewer keyword");
    action = msg("Search with this change");
  }
  if (suggestion.kind === "source-verified") {
    heading = msg("Matches with recent source verification");
    action = msg("Use source verification only");
  }
  if (suggestion.kind === "without-verification") {
    heading = msg("Matches without the verification filter");
    action = msg("Remove only the verification filter");
  }
  let alternativeSkill: string | undefined;
  if (suggestion.kind === "other-required-skill") {
    const requirement = jobs[0]?.requirements.find(
      (row) => row.priority === "mandatory" && row.skills.includes(suggestion.skill),
    );
    alternativeSkill = skillLabel(
      suggestion.skill,
      labelsForLocale(locale, {
        en: requirement?.skillLabels,
        zhTw: requirement?.skillLabelsZhTw,
      }),
    );
    heading = msg("Roles that require {skill}");
    action = msg("Search for this required skill");
  }
  return (
    <section className="section-block job-search-recovery" aria-label={t("Other published roles")}>
      <Heading>{t(heading, alternativeSkill ? { skill: alternativeSkill } : undefined)}</Heading>
      {suggestion.kind === "related-path" && (
        <p>
          {t(
            "These postings mention related terms. Only the career path filter was removed for this preview.",
          )}
        </p>
      )}
      {suggestion.kind === "structured" && (
        <>
          <p>
            {t("Preview these filters before applying them. Your other selections stay in place.")}
          </p>
          <div className="tags catalog-suggested-filters">
            {suggestion.query.q && (
              <span className="skill-tag">
                {t("Search jobs")} · {suggestion.query.q}
              </span>
            )}
            {suggestion.query.location && (
              <span className="skill-tag">
                {t("Location")} · {suggestion.query.location}
              </span>
            )}
            {suggestion.query.workplace && (
              <span className="skill-tag">
                {t("Workplace")} · {t(suggestion.query.workplace)}
              </span>
            )}
            {suggestion.query.level && (
              <span className="skill-tag">
                {t("Level")} · {t(suggestion.query.level)}
              </span>
            )}
          </div>
        </>
      )}
      {suggestion.kind === "topic" && (
        <p>
          {t("Try “{keywords}” in English. Your other search filters stay in place.", {
            keywords: suggestion.query.q,
          })}
        </p>
      )}
      {suggestion.kind === "keyword" && (
        <p>
          {t("Try “{keywords}” without “{removed}”. Your other search filters stay in place.", {
            keywords: suggestion.query.q,
            removed: suggestion.removed,
          })}
        </p>
      )}
      {suggestion.kind === "preferred-skill" && (
        <p>
          {t(
            "These employers list the selected skill as preferred. Your other search filters stay in place.",
          )}
        </p>
      )}
      {suggestion.kind === "other-required-skill" && (
        <p>{t("These roles match your location and the rest of your search filters.")}</p>
      )}
      {suggestion.kind === "recent" && query && (
        <p>{t("These roles may differ from your original location, workplace or level.")}</p>
      )}
      {suggestion.kind === "source-verified" && (
        <p>
          {t(
            "Keep your other filters and show roles with a successful source check in the past 7 days.",
          )}
        </p>
      )}
      {suggestion.kind === "without-verification" && (
        <p>
          {t("These roles match your other filters. Check the original posting before applying.")}
        </p>
      )}
      <ul className="detail-list">
        {jobs.map((job) => {
          const text = localizedJobText(job, locale);
          const mention =
            suggestion.kind === "related-path"
              ? suggestion.mentions.find((row) => row.job.versionId === job.versionId)
              : undefined;
          const source =
            (mention || suggestion.kind === "without-verification") &&
            catalogOpeningSource(job, suggestion.asOf);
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
                {job.company} · {job.location || t("Location not specified")} ·{" "}
                {job.workplace ? t(job.workplace) : t("Workplace not specified")}
              </div>
              {mention && (
                <div className="catalog-path-mention">
                  <span>{t(getCareerPath(job.specialization).title)}</span>
                  {"index" in mention ? (
                    <>
                      <Link
                        href={publicRoleRequirementHref(job, mention.index)}
                        prefetch={false}
                        className="text-link"
                      >
                        {mention.field === "mandatory"
                          ? t("Mandatory requirements")
                          : t("Preferred requirements")}{" "}
                        · {mention.term}
                      </Link>
                      <Link
                        href={requirementPracticeHref(job, mention.index)}
                        prefetch={false}
                        className="text-link"
                      >
                        {t("Practice this requirement")}
                        <span className="sr-only"> · {text.title}</span>
                      </Link>
                    </>
                  ) : (
                    <span>
                      {mention.field === "title" ? t("Role title") : t("Responsibilities")} ·{" "}
                      {mention.term}
                    </span>
                  )}
                </div>
              )}
              {source && (
                <OpeningStatus
                  job={job}
                  sourceId={source.id}
                  shareInCatalog
                  search={suggestion.query}
                />
              )}
            </li>
          );
        })}
      </ul>
      <Link
        className="button secondary"
        href={jobSearchHref(suggestion.query)}
        prefetch={false}
        onNavigate={(event) => {
          if (!onApply) return;
          event.preventDefault();
          onApply(suggestion.query);
        }}
      >
        {t(action)}
      </Link>
    </section>
  );
}
