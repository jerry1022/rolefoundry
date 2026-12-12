"use client";
import { useMemo, useState, type ReactNode } from "react";
import { useI18n } from "@/lib/i18n";
import { comparisonHref, maxComparedRoles } from "@/modules/jobs/comparison";
import { locationMatches } from "@/modules/jobs/location";
import { rankedExampleRoles } from "@/modules/jobs/example-shortlist";
import { workplaces, localizedJobText, type PublishedJob } from "@/modules/jobs/model";
import { searchSkills } from "@/modules/jobs/search-skills";
import { publicRoleRequirementHref } from "@/modules/jobs/requirement-focus";
import { localizedSkillName, type SkillDictionary } from "@/modules/skills/model";
import { GuardedLink } from "../ui/navigation-guard";
import styles from "./resume-examples.module.css";

export function RelatedJobResults({
  jobs,
  dictionary,
  skills,
  review,
  empty,
  heading: Heading,
}: {
  jobs: PublishedJob[];
  dictionary: SkillDictionary;
  skills: ReadonlySet<string>;
  empty: string;
  review?: (job: PublishedJob) => ReactNode;
  heading: "h2" | "h3";
}) {
  const { t, locale } = useI18n();
  const [asOf] = useState(() => Date.now());
  const [location, setLocation] = useState("");
  const [workplace, setWorkplace] = useState("");
  const [visited, setVisited] = useState(new Set<string>());
  const filtered = Boolean(location.trim() || workplace);
  const { total, ranked } = useMemo(() => {
    const { eligible, total } = searchSkills(jobs, asOf);
    return { total, ranked: rankedExampleRoles(eligible, skills, asOf) };
  }, [skills, jobs, asOf]);
  const roles = ranked
    .filter(
      ({ job }) =>
        (!workplace || job.workplace === workplace) &&
        (!location.trim() || locationMatches(job.location ?? "", location)),
    )
    .slice(0, maxComparedRoles);
  const names = new Map(
    dictionary.skills.map((skill) => [skill.id, localizedSkillName(skill, locale)]),
  );
  return (
    <>
      {(ranked.length > 0 || filtered) && (
        <details className={styles.filters}>
          <summary>{t("Filter by location or workplace")}</summary>
          <div>
            <label>
              {t("Location")}
              <input
                type="search"
                className="text-input"
                autoComplete="off"
                spellCheck={false}
                maxLength={200}
                placeholder={t("Taipei")}
                value={location}
                onChange={(event) => setLocation(event.currentTarget.value)}
              />
            </label>
            <label>
              {t("Workplace")}
              <select
                className="text-input"
                value={workplace}
                onChange={(event) => setWorkplace(event.currentTarget.value)}
              >
                <option value="">{t("Any workplace")}</option>
                {workplaces.map((value) => (
                  <option key={value} value={value}>
                    {t(value)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="muted">
            {t(
              "Use a location named in the posting. Remote jobs can still have location restrictions.",
            )}
          </p>
        </details>
      )}
      {filtered && (
        <div className={styles.active}>
          <span>{[location.trim(), workplace && t(workplace)].filter(Boolean).join(" · ")}</span>
          <button
            type="button"
            className="text-link"
            onClick={() => {
              setLocation("");
              setWorkplace("");
            }}
          >
            {t("Reset filters")}
          </button>
        </div>
      )}
      <p role="status">
        {roles.length
          ? t("Roles to review · {count}", { count: roles.length })
          : filtered
            ? t("No matching roles with these filters. Try a different location or workplace.")
            : empty}
      </p>
      <p className="muted">
        {t(
          "Compared {count} public roles on this page. Up to three are ordered by shared required skill tags. Check the full requirements and current availability.",
          { count: total },
        )}
      </p>
      {/* Only previously opened reviews need to survive outside the three visible results. */}
      {ranked.map((item) => {
        const { job, matches, exampleIndex } = item;
        const viewed = visited.has(job.versionId);
        if (!roles.includes(item) && !viewed) return null;
        const content = localizedJobText(job, locale);
        return (
          <article key={job.versionId} className={styles.match} hidden={!roles.includes(item)}>
            <Heading lang={content.lang}>{content.title}</Heading>
            <p>
              {job.company} · {job.location || t("Location not specified")} ·{" "}
              {job.workplace ? t(job.workplace) : t("Workplace not specified")}
            </p>
            <strong>
              {t("Shared skill terms · {skills}", {
                skills: matches.map((id) => names.get(id) ?? id).join(" · "),
              })}
            </strong>
            <blockquote lang="en">{job.requirements[exampleIndex].text}</blockquote>
            <GuardedLink
              className="text-link"
              href={publicRoleRequirementHref(job, exampleIndex)}
              target="_blank"
              rel="noopener noreferrer"
              prefetch={false}
            >
              {t("Review public role")} <span className="sr-only">{t("Opens in a new tab")}</span>
            </GuardedLink>
            {review && (
              <details
                onToggle={(event) => {
                  if (event.currentTarget.open && !viewed)
                    setVisited((current) => new Set([...current, job.versionId]));
                }}
              >
                <summary>{t("Pair my examples with this role")}</summary>
                {viewed && review(job)}
              </details>
            )}
          </article>
        );
      })}
      <div className="button-row">
        {roles.length >= 2 && (
          <GuardedLink
            className={`text-link ${styles.practice}`}
            href={comparisonHref(roles.map(({ job }) => job.id))}
            prefetch={false}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("Compare these roles")} <span className="sr-only">{t("Opens in a new tab")}</span>
          </GuardedLink>
        )}
        <GuardedLink
          className={`text-link ${styles.practice}`}
          href="/jobs/"
          prefetch={false}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t("Search jobs")} <span className="sr-only">{t("Opens in a new tab")}</span>
        </GuardedLink>
      </div>
    </>
  );
}
