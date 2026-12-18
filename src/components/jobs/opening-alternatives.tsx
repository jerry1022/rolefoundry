"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, Mic, SearchCheck } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { createCatalogClient } from "@/modules/jobs/adapters/http-client";
import { companyCandidate } from "@/modules/jobs/company-directory";
import type { PublishedJob } from "@/modules/jobs/model";
import { openingAlternatives, type OpeningAlternative } from "@/modules/jobs/opening-alternatives";
import { relatedRoleQueries } from "@/modules/jobs/related-roles";
import {
  publicRoleRequirementHref,
  requirementPracticeHref,
} from "@/modules/jobs/requirement-focus";
import { jobSearchHref } from "@/modules/jobs/search-link";
import { widerJobSearch } from "@/modules/jobs/search-recovery";
import { skillLabel } from "@/modules/skills/model";

const catalog = createCatalogClient();

export function OpeningAlternatives({
  job,
  initial,
}: {
  job: PublishedJob;
  initial?: OpeningAlternative[];
}) {
  const { t, fmt, locale } = useI18n();
  const [items, setItems] = useState(initial);
  useEffect(() => {
    // For an in-session delisting, query only the public path and first two required skills.
    if (initial) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(6000)]);
    void Promise.allSettled(
      relatedRoleQueries(job).map((query) =>
        catalog.list({ ...query, freshness: "recent-validation" }, signal),
      ),
    ).then((pages) => {
      if (controller.signal.aborted) return;
      const jobs = pages.flatMap((page) => (page.status === "fulfilled" ? page.value.data : []));
      const revisions = new Map<string, PublishedJob>();
      for (const candidate of jobs) {
        const previous = revisions.get(candidate.id);
        if (!previous || previous.revision < candidate.revision)
          revisions.set(candidate.id, candidate);
      }
      setItems(
        openingAlternatives(job, Array.from(revisions.values(), companyCandidate), Date.now()),
      );
    });
    return () => controller.abort();
  }, [job, initial]);
  return (
    <section className="opening-alternatives" aria-labelledby="alternatives-heading">
      <h2 id="alternatives-heading">
        <SearchCheck aria-hidden="true" size={20} />
        {t("Other roles to consider")}
      </h2>
      <p>{t("We couldn’t confirm this opening. Check the original listing before applying.")}</p>
      {!items && <p role="status">{t("Looking for recently checked roles…")}</p>}
      {items && items.length > 0 && (
        <ul>
          {items.map((role) => {
            const title = (locale === "zh-TW" && role.translatedTitle) || role.title;
            const focus = role.focus;
            const skill =
              focus && ((locale === "zh-TW" && focus.zh) || t(focus.en || skillLabel(focus.skill)));
            return (
              <li key={role.id}>
                <div className="muted">{role.company}</div>
                <Link
                  className="alternative-title"
                  prefetch={false}
                  href={focus ? publicRoleRequirementHref(role, focus.index) : `/roles/${role.id}/`}
                >
                  {title} <ArrowUpRight aria-hidden="true" size={15} />
                </Link>
                <div>
                  {[
                    role.location || t("Location not specified"),
                    role.workplace && t(role.workplace),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
                <time className="muted" dateTime={role.checkedAt}>
                  {role.employer
                    ? t("Found on employer site · {date}", { date: fmt.date(role.checkedAt) })
                    : t("Source checked · {date}", { date: fmt.date(role.checkedAt) })}
                </time>
                <strong>
                  {skill
                    ? t("Both require {skill}", { skill })
                    : t("Same field · compare the requirements")}
                </strong>
                {focus && skill && (
                  <Link
                    prefetch={false}
                    className="text-link"
                    href={requirementPracticeHref(role, focus.index)}
                  >
                    <Mic aria-hidden="true" size={16} />
                    {t("Practice {skill}", { skill })}
                    <span className="sr-only">
                      {" "}
                      · {role.company} · {title}
                    </span>
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <Link className="text-link" href={jobSearchHref(widerJobSearch())} prefetch={false}>
        {t("Browse verified roles")}
      </Link>
    </section>
  );
}
