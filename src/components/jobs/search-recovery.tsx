"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { msg, useI18n } from "@/lib/i18n";
import { createCatalogClient } from "@/modules/jobs/adapters/http-client";
import { localizedJobText, type JobQuery } from "@/modules/jobs/model";
import type { CatalogClient } from "@/modules/jobs/ports";
import { jobSearchHref } from "@/modules/jobs/search-link";
import { suggestJobSearch, type JobSearchSuggestion } from "@/modules/jobs/search-recovery";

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
  onApply,
}: {
  catalog?: CatalogClient;
  query?: JobQuery;
  onApply?: (query: JobQuery) => void;
}) {
  const { t, locale } = useI18n();
  const [suggestion, setSuggestion] = useState<JobSearchSuggestion | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void suggestJobSearch(catalog, query, controller.signal).then((result) => {
      if (!controller.signal.aborted) setSuggestion(result);
    });
    return () => controller.abort();
  }, [catalog, query]);
  if (!suggestion) return null;
  const { jobs } = suggestion;
  const Heading = query ? "h3" : "h2";
  return (
    <section className="section-block" aria-label={t("Other published roles")}>
      <Heading>
        {suggestion.kind === "relaxed"
          ? t(relaxedLabels[suggestion.filter])
          : query?.requiredSkill
            ? t("Recently verified roles requiring the selected skill")
            : t("Recently verified roles across the catalog")}
      </Heading>
      {suggestion.kind === "recent" && query && (
        <p>{t("These roles may differ from your original location, workplace or level.")}</p>
      )}
      <ul className="detail-list">
        {jobs.map((job) => {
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
                {job.company} · {job.location || t("Location not specified")} ·{" "}
                {job.workplace ? t(job.workplace) : t("Workplace not specified")}
              </div>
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
        {suggestion.kind === "relaxed" ? t("Search with this change") : t("Browse verified roles")}
      </Link>
    </section>
  );
}
