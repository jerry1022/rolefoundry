import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import type { JobQuery, PublishedJob } from "@/modules/jobs/model";
import { publicRoleRequirementHref } from "@/modules/jobs/requirement-focus";
import { labelsForLocale, skillLabel } from "@/modules/skills/model";

export function JobCardSkills({
  job,
  query,
  onNavigate,
}: {
  job: PublishedJob;
  query: JobQuery;
  onNavigate: () => void;
}) {
  const { t, locale } = useI18n();
  const mandatory = new Map<string, number>();
  const preferred = new Map<string, number>();
  job.requirements.forEach(({ priority, skills }, index) => {
    const group = priority === "mandatory" ? mandatory : preferred;
    for (const skill of skills) if (!group.has(skill)) group.set(skill, index);
  });
  // Put the search skill first, even when the posting tags many requirements.
  const focus = query.requiredSkill;
  const required = [...mandatory.keys()]
    .sort((a, b) => Number(b === focus) - Number(a === focus))
    .slice(0, 3);
  const plus = query.preferredSkill;
  const showPlus = plus && preferred.has(plus) && !mandatory.has(plus);
  if (!required.length && !showPlus) return null;
  function skillLink(skill: string, index: number) {
    const row = job.requirements[index];
    const label = skillLabel(
      skill,
      labelsForLocale(locale, { en: row.skillLabels, zhTw: row.skillLabelsZhTw }),
    );
    return (
      <Link
        key={skill}
        className="catalog-skill-link"
        prefetch={false}
        href={publicRoleRequirementHref(job, index)}
        onNavigate={onNavigate}
        aria-label={t("View the {skill} requirement for {title}", {
          skill: label,
          title: job.title,
        })}
      >
        {label}
        <ArrowUpRight size={13} aria-hidden="true" />
      </Link>
    );
  }
  return (
    <div className="catalog-skill-links">
      {showPlus && (
        <div>
          <span>{t("Preferred skill")}</span>
          {skillLink(plus, preferred.get(plus)!)}
        </div>
      )}
      {required.length > 0 && (
        <div>
          <span>{t("Required skills")}</span>
          {required.map((skill) => skillLink(skill, mandatory.get(skill)!))}
        </div>
      )}
    </div>
  );
}
