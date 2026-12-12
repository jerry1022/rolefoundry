"use client";
import { useMemo, useState, type RefObject } from "react";
import { useI18n } from "@/lib/i18n";
import { RelatedJobResults } from "../outcomes/related-job-results";
import type { PublishedJob } from "@/modules/jobs/model";
import { taggedResumeExamples } from "@/modules/outcomes/resume-examples";
import type { SkillDictionary } from "@/modules/skills/model";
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
  const { t } = useI18n();
  const skills = useMemo(
    () => new Set(taggedResumeExamples(text, dictionary).flatMap((line) => line.skills)),
    [text, dictionary],
  );
  return (
    <RelatedJobResults
      jobs={jobs}
      dictionary={dictionary}
      skills={skills}
      heading="h2"
      empty={t(
        "No required skill tags matched. Try naming a tool you used or browse the full list.",
      )}
      review={(job) => <ExpandableReview job={job} dictionary={dictionary} text={text} />}
    />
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
