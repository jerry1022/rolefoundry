import { z } from "zod";
import { skillIdSchema } from "../skills/model";
import { resourceUrl } from "./model";

export const learningPracticeSourceSchema = z.object({ planId: z.uuid(), referenceId: z.uuid() });
export type LearningPracticeSource = z.infer<typeof learningPracticeSourceSchema>;

export const learningPracticePortfolioSchema = learningPracticeSourceSchema.extend({
  ownerId: z.uuid(),
  url: resourceUrl,
  summary: z.string().min(1).max(1000),
  createdAt: z.iso.datetime({ offset: true }),
  skills: z.array(skillIdSchema),
});
export type LearningPracticePortfolio = z.infer<typeof learningPracticePortfolioSchema>;

export function learningPracticePortfolioHref(planId: string, referenceId: string) {
  return `/skills/?${new URLSearchParams({ learningPlan: planId, learningReference: referenceId })}#capability-evidence`;
}

export function learningPracticeSourceFromSearch(search: string): LearningPracticeSource | null {
  const params = new URLSearchParams(search);
  const plans = params.getAll("learningPlan");
  const references = params.getAll("learningReference");
  if (plans.length !== 1 || references.length !== 1) return null;
  const source = learningPracticeSourceSchema.safeParse({
    planId: plans[0],
    referenceId: references[0],
  });
  return source.success ? source.data : null;
}
