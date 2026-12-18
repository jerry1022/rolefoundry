"use client";

import { useEffect, useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { createCatalogClient } from "@/modules/jobs/adapters/http-client";
import type { CatalogPage } from "@/modules/jobs/model";
import { preparationSkillMatcher } from "@/modules/outcomes/preparation-skills";
import { createSkillClient } from "@/modules/skills/adapters/http-client";
import type { SkillDictionary } from "@/modules/skills/model";
import { RelatedJobResults } from "../outcomes/related-job-results";
import styles from "../outcomes/resume-examples.module.css";

type List = { page: CatalogPage; dictionary: SkillDictionary };
const catalog = createCatalogClient();

export default function WarmupLineJobs({ line }: { line: string }) {
  const { t } = useI18n();
  const [list, setList] = useState<List | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (failed) return;
    const controller = new AbortController();
    // A lazy panel may unmount and mount again in the same turn. Only the
    // surviving effect should consume the initial request (including a failure).
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]);
      const skills = createSkillClient((input, init) => fetch(input, { ...init, signal }));
      // Both requests are identical for every guest. Match terms only after the catalog is loaded.
      void Promise.all([catalog.list({ q: "", limit: 50 }, signal), skills.get()])
        .then(([page, dictionary]) => {
          if (!controller.signal.aborted) setList({ page, dictionary });
        })
        .catch(() => {
          if (!controller.signal.aborted) setFailed(true);
        });
    });
    return () => controller.abort();
  }, [failed]);
  const tags = useMemo(
    () => new Set(list ? preparationSkillMatcher(list.dictionary)(line, 20) : []),
    [list, line],
  );
  if (failed)
    return (
      <button type="button" className="text-link" onClick={() => setFailed(false)}>
        {t("Job list unavailable. Retry search")}
      </button>
    );
  if (!list) return <p role="status">{t("Loading public requirements…")}</p>;
  return (
    <div className={styles.box}>
      <p>
        {t(
          "The browser compares this line with public roles. Skill matches can guide practice but do not establish experience.",
        )}
      </p>
      <RelatedJobResults
        page={list.page}
        catalog={catalog}
        dictionary={list.dictionary}
        skills={tags}
        heading="h3"
        empty={t(
          "No required skill tags matched. Try naming a tool you used or browse the full list.",
        )}
      />
    </div>
  );
}
