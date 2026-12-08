import type { preparePacket } from "./planner";

export function preparationPracticeTopics(
  plan: Pick<ReturnType<typeof preparePacket>, "requirements" | "completedSkillIds">,
) {
  const completed = new Set(plan.completedSkillIds);
  const required = new Set(
    plan.requirements
      .filter(({ priority }) => priority === "mandatory")
      .flatMap(({ skillIds }) => skillIds),
  );
  const detected = [...new Set(plan.requirements.flatMap(({ skillIds }) => skillIds))];
  const missingRequired = (id: string) => required.has(id) && !completed.has(id);
  const rank = (id: string) => (completed.has(id) ? 2 : required.has(id) ? 0 : 1);
  return detected
    .sort((first, second) => rank(first) - rank(second))
    .slice(0, 5)
    .map((id) => ({ id, missingRequired: missingRequired(id) }));
}
