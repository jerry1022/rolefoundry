import type { Locale } from "../../lib/i18n";
import { careerPathIds, type CareerPathId } from "../jobs/specializations";
import { courseLessons, pytorchCourse, dataAnalyticsCourse } from "./course-lessons";

export const rolePairs = [
  ["ai-llm-applications", "ai-automation-operations"],
  ["data-analytics-science", "data-engineering"],
  ["machine-learning", "ai-research"],
  ["mlops-platform", "computer-vision-edge"],
  ["ai-product-consulting", "ai-design-content"],
] as const satisfies readonly (readonly [CareerPathId, CareerPathId])[];

type NextStep = { title: string; path: string; prompt: 1 | 2 | 3 };
export const firstCourse = {
  "ai-llm-applications": {
    title: "Building and Evaluating Advanced RAG",
    path: courseLessons["advanced-rag-pipeline"].path,
    prompt: 1,
  },
  "ai-automation-operations": {
    title: "Event-Driven Agentic Document Workflows",
    path: courseLessons["agent-human-review"].path,
    prompt: 1,
  },
  "data-analytics-science": { ...dataAnalyticsCourse, prompt: 1 },
  "data-engineering": {
    title: "Data Engineering",
    path: "/specializations/data-engineering",
    prompt: 1,
  },
  "machine-learning": {
    title: "Machine Learning Specialization",
    path: "/specializations/machine-learning",
    prompt: 2,
  },
  "ai-research": { ...pytorchCourse, prompt: 1 },
  "mlops-platform": {
    title: "Machine Learning in Production",
    path: "/courses/machine-learning-in-production",
    prompt: 1,
  },
  "computer-vision-edge": { ...pytorchCourse, prompt: 1 },
  "ai-product-consulting": {
    title: "AI for Everyone",
    path: "/courses/ai-for-everyone",
    prompt: 1,
  },
  "ai-design-content": {
    title: "ChatGPT Prompt Engineering for Developers",
    path: courseLessons["prompt-iteration"].path,
    prompt: 2,
  },
} as const satisfies Record<CareerPathId, NextStep>;

export function roleFinderHref(locale: Locale, id?: CareerPathId) {
  const base = "/courses/role-finder/" + (locale === "en" ? "" : locale.toLowerCase() + "/");
  return id ? base + "#role=" + id : base;
}
export function sharedDirection(hash: string) {
  return careerPathIds.find((id) => hash === "#role=" + id);
}
export function roleCourseHref(id: CareerPathId) {
  const url = new URL(firstCourse[id].path, "https://www.deeplearning.ai");
  url.search = new URLSearchParams({
    utm_source: "rolefoundry",
    utm_medium: "referral",
    utm_campaign: "role_finder",
  }).toString();
  return url.href;
}
