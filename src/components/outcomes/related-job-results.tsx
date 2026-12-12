"use client";
import { useMemo, useState, type ReactNode } from "react";
import { useI18n } from "@/lib/i18n";
import { comparisonHref } from "@/modules/jobs/comparison";
import { exampleShortlist } from "@/modules/jobs/example-shortlist";
import { localizedJobText, type PublishedJob } from "@/modules/jobs/model";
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
  const { total, roles } = useMemo(() => {
    const { eligible, total } = searchSkills(jobs, asOf);
    return { total, roles: exampleShortlist(eligible, skills, asOf) };
  }, [skills, jobs, asOf]);
  const names = new Map(
    dictionary.skills.map((skill) => [skill.id, localizedSkillName(skill, locale)]),
  );
  return (
    <>
      <p role="status">
        {roles.length ? t("Roles to review · {count}", { count: roles.length }) : empty}
      </p>
      <p className="muted">
        {t(
          "Compared {count} public roles on this page. Up to three are ordered by shared required skill tags. Check the full requirements and current availability.",
          { count: total },
        )}
      </p>
      {roles.map(({ job, matches, exampleIndex }) => {
        const content = localizedJobText(job, locale);
        return (
          <article key={job.versionId} className={styles.match}>
            <Heading lang={content.lang}>{content.title}</Heading>
            <p>
              {job.company} · {job.location}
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
            {review?.(job)}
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
