"use client";
import { useMemo, useState, type RefObject } from "react";
import { useI18n } from "@/lib/i18n";
import type { SkillDictionary } from "@/modules/skills/model";
import type { PublishedJob } from "@/modules/jobs/model";
import { preparationSkillMatcher } from "@/modules/outcomes/preparation-skills";
import { ResumeExamples, ResumePairings } from "../outcomes/resume-examples";

export function RoleExampleReview(
  props: {
    dictionary: SkillDictionary;
    job: PublishedJob;
  } & ({ text: string } | { dirty: RefObject<boolean> }),
) {
  const { job, dictionary } = props;
  const { t } = useI18n();
  const [requiredOnly, setRequiredOnly] = useState(false);
  const requirements = useMemo(() => {
    const match = preparationSkillMatcher(dictionary);
    return job.requirements.map(({ text, priority, skills }) => ({
      text,
      priority,
      skillIds: [...new Set([...skills, ...match(text, 20)])],
    }));
  }, [job, dictionary]);
  const mandatory = requirements.filter((r) => r.priority === "mandatory").length;
  const review = { job, dictionary, requiredOnly, requirements };
  return (
    <>
      {mandatory > 0 && mandatory < requirements.length && (
        <label className="preparation-check">
          <input
            type="checkbox"
            checked={requiredOnly}
            onChange={(e) => setRequiredOnly(e.target.checked)}
          />
          {t("Show only required items in this preview ({count})", { count: mandatory })}
        </label>
      )}
      {"text" in props ? (
        <ResumePairings {...review} text={props.text} />
      ) : (
        <ResumeExamples {...review} dirty={props.dirty} />
      )}
    </>
  );
}
