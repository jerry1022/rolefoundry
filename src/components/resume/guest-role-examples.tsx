"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import type { SkillDictionary } from "@/modules/skills/model";
import type { PublishedJob } from "@/modules/jobs/model";
import { preparationSkillMatcher } from "@/modules/outcomes/preparation-skills";
import { GuardedLink, useNavigationCheck } from "../ui/navigation-guard";
import { ResumeExamples } from "../outcomes/resume-examples";

export function GuestRoleExamples({
  job,
  dictionary,
}: {
  job: PublishedJob;
  dictionary: SkillDictionary;
}) {
  const { t } = useI18n();
  const dirty = useRef(false);
  const [requiredOnly, setRequiredOnly] = useState(false);
  const requirements = useMemo(() => {
    const match = preparationSkillMatcher(dictionary);
    return job.requirements.map(({ text, priority }) => ({
      text,
      priority,
      skillIds: match(text, 20),
    }));
  }, [job, dictionary]);
  const mandatory = requirements.filter((r) => r.priority === "mandatory").length;
  useNavigationCheck(
    () => !dirty.current || window.confirm(t("Leave without keeping your local examples?")),
  );
  useEffect(() => {
    function leave(event: BeforeUnloadEvent) {
      if (!dirty.current) return;
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, []);
  return (
    <section
      className="panel"
      aria-label={t("Review examples without signing in")}
      style={{ overflowWrap: "anywhere" }}
    >
      <h2>{t("Review examples without signing in")}</h2>
      <p lang="en">
        {job.company} · {job.title}
      </p>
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
      <ResumeExamples
        job={job}
        requirements={requirements}
        requiredOnly={requiredOnly}
        dirty={dirty}
        dictionary={dictionary}
      />
      <GuardedLink className="text-link" prefetch={false} href={`/roles/${job.id}/`}>
        {t("Review public role")}
      </GuardedLink>
    </section>
  );
}
