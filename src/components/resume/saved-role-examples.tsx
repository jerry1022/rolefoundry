"use client";
import { useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { createCatalogClient } from "@/modules/jobs/adapters/http-client";
import { localizedJobText, type PublishedJob } from "@/modules/jobs/model";
import { searchSkills } from "@/modules/jobs/search-skills";
import type { SkillDictionary } from "@/modules/skills/model";
import { BrowserRoleLookup, useBrowserRoleLookup } from "../jobs/browser-role-lookup";
import { browserRolesAnchor, type BrowserRole } from "../jobs/browser-roles";
import { GuardedLink } from "../ui/navigation-guard";
import styles from "../outcomes/resume-examples.module.css";
import { RoleExampleReview } from "./role-example-review";

const catalog = createCatalogClient();
type Review = { text: string; dictionary: SkillDictionary; jobs: PublishedJob[] };

export function SavedRoleExamples({ rows, jobs, ...review }: Review & { rows: BrowserRole[] }) {
  const { t } = useI18n();
  const eligible = useMemo(() => searchSkills(jobs, Date.now()).eligible, [jobs]);
  return (
    <section aria-label={t("Roles saved in this browser")}>
      <p>
        {t(
          "Review every requirement, including those without skill tags. Open a role to pair your own examples.",
        )}
      </p>
      {rows.map((row) => (
        <SavedRoleExample {...review} key={row.id + row.versionId} row={row} jobs={eligible} />
      ))}
    </section>
  );
}

function SavedRoleExample({ row, jobs, text, dictionary }: Review & { row: BrowserRole }) {
  const { t, locale } = useI18n();
  const { job, lookup, checkOne } = useBrowserRoleLookup(row, jobs, catalog);
  const [opened, setOpened] = useState(false);
  const title = job ? localizedJobText(job, locale).title : row.title;
  const current = job && job.versionId === row.versionId;
  return (
    <details
      className={styles.match}
      onToggle={(event) => {
        if (event.currentTarget.open) setOpened(true);
      }}
    >
      <summary>
        {job?.company ?? row.company} · {title}
      </summary>
      {!job ? (
        <BrowserRoleLookup title={title} lookup={lookup} checkOne={checkOne} />
      ) : current ? (
        opened && <RoleExampleReview job={job} text={text} dictionary={dictionary} />
      ) : (
        <p>{t("Updated since you saved it. Review the current requirements.")}</p>
      )}
      <GuardedLink
        className={`text-link ${styles.practice}`}
        href={job && !current ? `/jobs/#${browserRolesAnchor}` : "/roles/" + row.id + "/"}
        prefetch={false}
        target="_blank"
        rel="noopener noreferrer"
      >
        {job && !current ? t("View browser list") : t("Review public role")}
        <span className="sr-only">
          {" "}
          · {title} · {t("Opens in a new tab")}
        </span>
      </GuardedLink>
    </details>
  );
}
