import { msg } from "./i18n";
import { requirementMatchesCourseTopic } from "@/modules/learning/role-resources";
import {
  aiProductPilotHref,
  agentEvaluationPracticeHref,
  dataPipelineReplayHref,
  llmRegressionPracticeHref,
  mlMonitoringPracticeHref,
  vllmBenchmarkPracticeHref,
} from "@/modules/learning/course-links";

export const workshops: Record<string, { path: string; label: string } | undefined> = {
  "ai-product-pilot": {
    path: aiProductPilotHref,
    label: msg("Decide whether to launch an AI pilot"),
  },
  "agent-evaluation": {
    path: agentEvaluationPracticeHref,
    label: msg("Practice evaluating AI agents"),
  },
  "llm-regression-testing": {
    path: llmRegressionPracticeHref,
    label: msg("Practice LLM regression testing"),
  },
  "data-engineering": {
    path: dataPipelineReplayHref,
    label: msg("Practice replaying a data pipeline"),
  },
  vllm: {
    path: vllmBenchmarkPracticeHref,
    label: msg("Compare LLM inference configurations"),
  },
  "production-ml-monitoring": {
    path: mlMonitoringPracticeHref,
    label: msg("Practice monitoring a model rollout"),
  },
};

/** Use a fixed local route. Pasted text must never be placed in a workshop URL. */
export function requirementWorkshop(requirement: { text: string }) {
  for (const [key, workshop] of Object.entries(workshops)) {
    if (workshop && requirementMatchesCourseTopic(requirement, key)) return workshop;
  }
}
