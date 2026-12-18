import { firstCourse } from "./role-finder";
import type { PracticeCase } from "./role-practice";

// Fixed public destinations for the preparation preview. Never construct a
// provider URL from a pasted description, job ID or resume.
export const scenarioCourses = {
  "late-events": firstCourse["data-engineering"],
  reconcile: firstCourse["data-analytics-science"],
  throughput: firstCourse["data-engineering"],
  "review-queue": {
    title: "Evaluating AI Agents",
    path: "/courses/evaluating-ai-agents",
  },
  support: firstCourse["ai-automation-operations"],
  conflict: firstCourse["ai-llm-applications"],
  undo: firstCourse["ai-design-content"],
  formats: {
    title: "AI Agents for Image and Video Generation",
    path: "/courses/ai-agents-for-image-and-video-generation",
  },
  voice: {
    title: "Prompt Engineering for Vision Models",
    path: "/courses/prompt-engineering-for-vision-models",
  },
} as const satisfies Record<PracticeCase["id"], { title: string; path: string }>;
