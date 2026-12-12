import {
  learningRadarHref,
  learningRadarSkill,
  learningRadarTopic,
  learningRadarTopicHref,
} from "../modules/jobs/search-link";
import { careerInterviewHref, careerInterviewPath } from "../modules/jobs/career-interview";
import { roleReturnTarget } from "../modules/jobs/role-signin";
import {
  interviewRequirementTarget,
  requirementExerciseHref,
} from "../modules/jobs/requirement-focus";
import {
  isWorkshopPortfolioKind,
  workshopPortfolioRoutes,
  workSamplePortfolioHref,
} from "../modules/outcomes/work-sample-portfolio";

export function accountReturnTarget(search: string, hash = "") {
  if (search.length > 4096) return null;
  const params = new URLSearchParams(search);
  if (params.has("returnInterviewPath")) {
    const path = careerInterviewPath(params, "returnInterviewPath");
    return path && !hash
      ? { kind: "interview-path" as const, href: careerInterviewHref(path) }
      : null;
  }
  if (params.has("returnInterviewRequirement")) {
    if (params.size !== 4 || hash || params.get("returnInterviewRequirement") !== "1") return null;
    const target = interviewRequirementTarget(params);
    return target
      ? {
          kind: "interview-requirement" as const,
          href: requirementExerciseHref("/interviews/", target, target.index),
        }
      : null;
  }
  if (params.has("returnWorkSample")) {
    if (params.size !== 1 || hash) return null;
    const kind = params.get("returnWorkSample");
    if (kind === "1") return { kind: "work-sample" as const, href: workSamplePortfolioHref };
    if (isWorkshopPortfolioKind(kind))
      return { kind: "work-sample" as const, href: workshopPortfolioRoutes[kind].href };
    return null;
  }
  if (params.has("returnLearningRadar")) {
    if (params.size !== 1 || hash) return null;
    const value = params.get("returnLearningRadar");
    const skill = learningRadarSkill(value);
    const topic = learningRadarTopic(value);
    if (skill) return { kind: "learning-radar" as const, href: learningRadarHref(skill) };
    if (topic) return { kind: "learning-radar" as const, href: learningRadarTopicHref(topic) };
    return null;
  }
  return roleReturnTarget(search, hash);
}
