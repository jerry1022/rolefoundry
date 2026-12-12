"use client";

import { exampleSearchAnchor } from "@/modules/jobs/search-link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ExampleShortlist } from "./example-shortlist";
import { SearchProjects } from "./search-projects";
import Link from "next/link";
import { ChartNoAxesColumn, ChevronDown } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { comparisonStudyHref } from "@/modules/jobs/comparison";
import { type PublishedJob } from "@/modules/jobs/model";
import { searchSkills } from "@/modules/jobs/search-skills";
import {
  publicRoleRequirementHref,
  requirementPracticeHref,
} from "@/modules/jobs/requirement-focus";
import { skillCoursesHref } from "@/modules/learning/course-links";
import { labelsForLocale, skillLabel } from "@/modules/skills/model";

export function SearchSkills({
  jobs,
  location,
  missing,
}: {
  jobs: PublishedJob[];
  location?: string;
  missing: ReadonlySet<string>;
}) {
  const { t, locale } = useI18n();
  const [requested, setRequested] = useState(false);
  const panel = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const navigate = () => setRequested(window.location.hash === "#" + exampleSearchAnchor);
    navigate();
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  useEffect(() => {
    if (requested && panel.current) {
      panel.current.open = true;
      panel.current.querySelector("summary")?.focus({ preventScroll: true });
      panel.current.scrollIntoView({ block: "start" });
    }
  }, [requested]);
  const [asOf, setAsOf] = useState<number | null>(null);
  const summary = useMemo(
    () =>
      asOf === null
        ? null
        : searchSkills(
            jobs.filter((job) => !missing.has(job.versionId)),
            asOf,
          ),
    [jobs, asOf, missing],
  );
  if (
    !requested &&
    (jobs.length < 2 ||
      !jobs.some(
        (job) =>
          job.sources.every((s) => !s.isDemo) &&
          job.requirements.some((r) => r.priority === "mandatory"),
      ))
  )
    return null;
  return (
    <details
      className="catalog-skills"
      id={exampleSearchAnchor}
      ref={panel}
      onToggle={(e) => {
        setAsOf(e.currentTarget.open ? Date.now() : null);
        if (!e.currentTarget.open) setRequested(false);
      }}
    >
      <summary>
        <ChartNoAxesColumn size={17} aria-hidden="true" />
        {t("Skill breakdown")}
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      {summary && (
        <div className="catalog-skills-panel panel">
          <h3>{t("Required skills in these results")}</h3>
          <p className="muted">
            {t(
              "Based on {count} loaded public roles with usable sources. Each role counts once per required skill. Check postings before applying.",
              { count: summary.total },
            )}
          </p>
          {missing.size > 0 && (
            <p className="muted">
              {t(
                "Roles missing from employer listings during this search are left out of these suggestions.",
              )}
            </p>
          )}
          {summary.choices.length > 0 && asOf !== null && (
            <ExampleShortlist summary={summary} asOf={asOf} initialOpen={requested} />
          )}
          {!summary.rows.length && <p>{t("No required skill tags in these public roles.")}</p>}
          <ol>
            {summary.rows.map(({ skill, count, examples }) => {
              const { job, index } = examples[0];
              const source = job.requirements[index];
              const label = t(
                skillLabel(
                  skill,
                  labelsForLocale(locale, { en: source.skillLabels, zhTw: source.skillLabelsZhTw }),
                ),
              );
              const study = examples.length > 1;
              const href = study
                ? comparisonStudyHref(
                    examples.map(({ job }) => job.id),
                    skill,
                  )
                : requirementPracticeHref(job, index);
              return (
                <li key={skill}>
                  <div className="catalog-skill-volume">
                    <strong>{label}</strong>
                    <span className="catalog-skill-track" aria-hidden="true">
                      <span style={{ width: (100 * count) / summary.total + "%" }} />
                    </span>
                    <span>
                      {count} / {summary.total}
                    </span>
                  </div>
                  <div className="catalog-skill-actions">
                    <Link
                      className="text-link"
                      prefetch={false}
                      href={publicRoleRequirementHref(job, index)}
                    >
                      {t("See a requirement at {company}", { company: job.company })}
                    </Link>
                    <Link className="text-link" prefetch={false} href={href}>
                      {study
                        ? t("Study across {count} roles", { count: examples.length })
                        : t("Practice this requirement")}
                    </Link>
                    <Link
                      className="text-link"
                      prefetch={false}
                      href={skillCoursesHref(skill, location)}
                    >
                      {t("Explore {skill} courses", { skill: label })}
                    </Link>
                  </div>
                </li>
              );
            })}
          </ol>
          <SearchProjects eligible={summary.eligible} />
        </div>
      )}
    </details>
  );
}
