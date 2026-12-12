import { requirementSchema } from "../jobs/model";
import { preparationSkillMatcher } from "../outcomes/preparation-skills";
import { canonicalSkillResolver } from "../skills/match-terms";
import type { SkillDictionary } from "../skills/model";

/** Suggest reviewed dictionary terms for an editor to check against the original posting. */
export function requirementTagReview(dictionary: SkillDictionary) {
  const match = preparationSkillMatcher(dictionary);
  const resolve = canonicalSkillResolver(dictionary);

  return (requirements: unknown) => {
    if (!Array.isArray(requirements)) return [];
    return requirements.slice(0, 20).map((requirement, index) => {
      const result = requirementSchema.safeParse(requirement);
      if (!result.success) return { index, invalid: true as const };
      const { text, priority, skills } = result.data;
      const canonical = skills.map(resolve);
      const known = new Set(canonical.filter((id) => id !== null));
      const invalidIds = skills.filter((id, i) => !canonical[i] || id !== canonical[i]);
      return {
        index,
        invalid: false as const,
        text,
        priority,
        known: [...known],
        invalidIds,
        suggestions:
          skills.length < 9 && !invalidIds.length
            ? match(text, 14)
                .filter((id) => !known.has(id))
                .slice(0, 5)
            : [],
      };
    });
  };
}

export function addReviewedTag(requirements: unknown, index: number, skill: string) {
  if (!Array.isArray(requirements)) return null;
  const row = requirements[index];
  const parsed = requirementSchema.safeParse(row);
  if (!parsed.success) return null;
  const next = { ...row, skills: [...parsed.data.skills, skill] };
  if (!requirementSchema.safeParse(next).success) return null;
  return requirements.map((entry, i) => (i === index ? next : entry));
}
