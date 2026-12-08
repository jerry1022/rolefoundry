import {
  learningRadarHref,
  learningRadarSkill,
  learningRadarTopic,
  learningRadarTopicHref,
} from "../modules/jobs/search-link";
import { roleReturnTarget } from "../modules/jobs/role-signin";
import {
  isWorkshopPortfolioKind,
  workshopPortfolioRoutes,
  workSamplePortfolioHref,
} from "../modules/outcomes/work-sample-portfolio";

export function accountReturnTarget(search: string, hash = "") {
  if (search.length > 4096) return null;
  const params = new URLSearchParams(search);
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
