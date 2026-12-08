import { canonicalSkillResolver } from "../skills/match-terms";
import type { SkillDictionary } from "../skills/model";
import type { preparePacket } from "./planner";

export function preparationPracticeSkills(
  plan: Pick<ReturnType<typeof preparePacket>, "requirements" | "relevantFacts">,
  dictionary: SkillDictionary,
) {
  const canonical = canonicalSkillResolver(dictionary);
  const confirmed = new Set(
    plan.relevantFacts
      .filter(({ state }) => state === "completed")
      .flatMap(({ skillIds }) => skillIds.map(canonical)),
  );
  const detected = [...new Set(plan.requirements.flatMap(({ skillIds }) => skillIds))];
  return detected
    .sort((first, second) => Number(confirmed.has(first)) - Number(confirmed.has(second)))
    .slice(0, 5);
}
