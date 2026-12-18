"use client";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useI18n } from "@/lib/i18n";
import { RelatedJobResults } from "../outcomes/related-job-results";
import type { CatalogClient } from "@/modules/jobs/ports";
import type { CatalogPage } from "@/modules/jobs/model";
import { taggedResumeExamples } from "@/modules/outcomes/resume-examples";
import type { SkillDictionary } from "@/modules/skills/model";
import { ExampleEntry } from "../outcomes/resume-examples";
import styles from "../outcomes/resume-examples.module.css";
import { savedExamplesAnchor, useBrowserRoles } from "../jobs/browser-roles";
import { SavedRoleExamples } from "./saved-role-examples";
import { RoleExampleReview } from "./role-example-review";

type Catalog = {
  page: CatalogPage;
  catalog: Pick<CatalogClient, "list">;
  dictionary: SkillDictionary;
};
export function ExampleRoleSearch({
  page,
  catalog,
  dictionary,
  dirty,
}: Catalog & { dirty: RefObject<boolean> }) {
  const { t } = useI18n();
  const rows = useBrowserRoles();
  const [saved, setSaved] = useState(false);
  const toggle = useRef<HTMLInputElement>(null);
  const entered = useRef(false);
  const showSaved = saved && rows.length > 0;
  useEffect(() => {
    if (!rows.length) setSaved(false);
    else if (!entered.current) {
      entered.current = true;
      if (window.location.hash === "#" + savedExamplesAnchor) {
        setSaved(true);
        toggle.current?.focus();
      }
    }
  }, [rows.length]);
  return (
    <section className={styles.box} aria-label={t("Find roles from my examples")}>
      {rows.length > 0 && (
        <label className={styles.saved}>
          <input
            id={savedExamplesAnchor}
            ref={toggle}
            type="checkbox"
            checked={showSaved}
            onChange={(e) => setSaved(e.target.checked)}
          />
          {t("Review saved roles with my resume examples")} · {rows.length}
        </label>
      )}
      <ExampleEntry
        dirty={dirty}
        action={showSaved ? t("Compare examples") : t("Find roles from my examples")}
      >
        {(text) => (
          <>
            {rows.length > 0 && (
              <div hidden={!showSaved}>
                <SavedRoleExamples
                  jobs={page.data}
                  dictionary={dictionary}
                  text={text}
                  rows={rows}
                />
              </div>
            )}
            <div hidden={showSaved}>
              <Matches text={text} page={page} catalog={catalog} dictionary={dictionary} />
            </div>
          </>
        )}
      </ExampleEntry>
    </section>
  );
}

function Matches({ page, catalog, dictionary, text }: Catalog & { text: string }) {
  const { t } = useI18n();
  const skills = useMemo(
    () => new Set(taggedResumeExamples(text, dictionary).flatMap((line) => line.skills)),
    [text, dictionary],
  );
  return (
    <RelatedJobResults
      page={page}
      catalog={catalog}
      dictionary={dictionary}
      skills={skills}
      heading="h2"
      empty={t(
        "No required skill tags matched. Try naming a tool you used or browse the full list.",
      )}
      review={(job) => <RoleExampleReview job={job} dictionary={dictionary} text={text} />}
    />
  );
}
