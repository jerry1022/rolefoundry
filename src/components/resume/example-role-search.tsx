"use client";
import { useMemo, useState, type RefObject } from "react";
import { useI18n } from "@/lib/i18n";
import { exampleShortlist } from "@/modules/jobs/example-shortlist";
import { localizedJobText, type PublishedJob } from "@/modules/jobs/model";
import { searchSkills } from "@/modules/jobs/search-skills";
import { publicRoleRequirementHref } from "@/modules/jobs/requirement-focus";
import { taggedResumeExamples } from "@/modules/outcomes/resume-examples";
import { localizedSkillName, type SkillDictionary } from "@/modules/skills/model";
import { GuardedLink } from "../ui/navigation-guard";
import { ExampleEntry } from "../outcomes/resume-examples";
import styles from "../outcomes/resume-examples.module.css";
import { RoleExampleReview } from "./role-example-review";

type Catalog = { jobs: PublishedJob[]; dictionary: SkillDictionary };
export function ExampleRoleSearch({
  jobs,
  dictionary,
  dirty,
}: Catalog & { dirty: RefObject<boolean> }) {
  const { t } = useI18n();
  return (
    <section className={styles.box} aria-label={t("Find roles from my examples")}>
      <ExampleEntry dirty={dirty} action={t("Find roles from my examples")}>
        {(text) => <Matches text={text} jobs={jobs} dictionary={dictionary} />}
      </ExampleEntry>
    </section>
  );
}

function Matches({ jobs, dictionary, text }: Catalog & { text: string }) {
  const { t, locale } = useI18n();
  const [asOf] = useState(() => Date.now());
  const { total, roles } = useMemo(() => {
    const { eligible, total } = searchSkills(jobs, asOf);
    const skills = new Set(taggedResumeExamples(text, dictionary).flatMap((line) => line.skills));
    return { total, roles: exampleShortlist(eligible, skills, asOf) };
  }, [text, dictionary, jobs, asOf]);
  const names = new Map(
    dictionary.skills.map((skill) => [skill.id, localizedSkillName(skill, locale)]),
  );
  return (
    <>
      <p role="status">
        {roles.length
          ? t("Roles to review · {count}", { count: roles.length })
          : t(
              "No required skill tags matched. Try naming a tool you used or browse the full list.",
            )}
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
            <h2 lang={content.lang}>{content.title}</h2>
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
            <ExpandableReview job={job} dictionary={dictionary} text={text} />
          </article>
        );
      })}
      <GuardedLink
        className="text-link"
        href="/jobs/"
        prefetch={false}
        target="_blank"
        rel="noopener noreferrer"
      >
        {t("Search jobs")} <span className="sr-only">{t("Opens in a new tab")}</span>
      </GuardedLink>
    </>
  );
}

function ExpandableReview({
  job,
  dictionary,
  text,
}: {
  job: PublishedJob;
  dictionary: SkillDictionary;
  text: string;
}) {
  const { t } = useI18n();
  const [visited, setVisited] = useState(false);
  return (
    <details
      onToggle={(event) => {
        if (event.currentTarget.open) setVisited(true);
      }}
    >
      <summary>{t("Pair my examples with this role")}</summary>
      {visited && <RoleExampleReview job={job} dictionary={dictionary} text={text} />}
    </details>
  );
}
