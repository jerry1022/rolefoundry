import type { PublishedJob } from "../modules/jobs/model";
import { requirementExerciseHref } from "../modules/jobs/requirement-focus";
import {
  courseWorkSampleForRequirement,
  courseWorkSampleRequirementHref,
} from "../modules/learning/course-work-samples";
import { msg } from "./i18n";
import { requirementMatchesCourseTopic } from "../modules/learning/role-resources";
import {
  aiProductPilotHref,
  promptBenchmarkHref,
  agentEvaluationPracticeHref,
  dataPipelineReplayHref,
  llmRegressionPracticeHref,
  mlMonitoringPracticeHref,
  recommendationPracticeHref,
  vllmBenchmarkPracticeHref,
} from "../modules/learning/course-links";

export const workshops: Record<string, { path: string; label: string } | undefined> = {
  "prompt-benchmark": {
    path: promptBenchmarkHref,
    label: msg("Compare three prompts on ten tickets"),
  },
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
  "recommendation-systems": {
    path: recommendationPracticeHref,
    label: msg("Compare two recommenders"),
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

/** The requirement row and its take-home checklist should lead to the same exercise. */
export function roleRequirementExercise(job: PublishedJob, index: number) {
  const requirement = job.requirements[index];
  if (!requirement) return;
  const project = courseWorkSampleForRequirement(requirement);
  if (project)
    return {
      href: courseWorkSampleRequirementHref(project, job, index),
      label: msg("Build a project for this requirement"),
    };
  const workshop = requirementWorkshop(requirement);
  if (workshop)
    return {
      href: requirementExerciseHref(workshop.path, job, index),
      label: msg("Try a practice scenario"),
    };
}
