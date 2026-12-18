import { skillLabels, skillSchema, type Skill } from "../skills/catalog";
import { companySkills, type CompanyOpening } from "./company-directory";

export function companyGuideHref(skill: Skill) {
  return "/jobs/companies/?requiredSkill=" + skill;
}

/** A comparison guide needs at least two distinct employers requiring the same reviewed skill. */
export function companyGuideSkills(openings: readonly CompanyOpening[]) {
  return companySkills(openings).flatMap((row) => {
    const skill = companyShareSkill(row.skill);
    return skill && row.examples.size >= 2 ? [skill] : [];
  });
}

export const companySkillAnchor = "company-skills";

export function companyShareSkill(value: unknown) {
  return skillSchema.safeParse(value).data;
}

// All URLs are rebuilt from one reviewed skill. No search string or employer is copied.
export function companySharing(origin: string, skill?: Skill) {
  const base = origin + "/jobs/companies/";
  const page = new URL(base);
  const image = new URL(base + "share-card/");
  const label = skill && skillLabels[skill];
  if (skill) {
    page.searchParams.set("requiredSkill", skill);
    image.searchParams.set("skill", skill);
  }
  const canonical = page.href;
  page.searchParams.set("utm_source", "rolefoundry_share");
  page.searchParams.set("utm_medium", "referral");
  page.searchParams.set("utm_campaign", "company_skills");
  if (skill) page.hash = companySkillAnchor;
  return {
    canonical,
    share: page.href,
    image: image.href,
    label,
    title: label ? label + " jobs by company" : "Companies hiring for AI jobs",
    description: label
      ? "Find employers that list " +
        label +
        " as a required skill. Explore a related DeepLearning.AI course and practice for a current opening."
      : "Explore AI openings by company. Compare remote roles, salary disclosure and recent source checks, then practice for an opening.",
  };
}
