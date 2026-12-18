import type { Locale } from "../../lib/i18n";
import { courseLessons } from "./course-lessons";
import { promptCourse } from "./prompt-benchmark";
import type { CareerPathId } from "../jobs/specializations";

interface Challenge {
  slug: string;
  topic: string;
  headline: string;
  description: string;
  course: string;
  lesson: keyof typeof courseLessons;
  career: CareerPathId;
  prompt: 1 | 2 | 3;
}

// Only fixed public identifiers are shared. The selected answer never enters a URL.
export const pythonChallenge = {
  slug: "python-retries",
  topic: "Python",
  headline: "Why did a retry replace a valid zero?",
  description:
    "Review a Python import that changes a zero on retry. Trace each row, fix the condition and practice with AI Python for Beginners on DeepLearning.AI.",
  course: "AI Python for Beginners",
  lesson: "python-file-handling",
  career: "data-engineering",
  prompt: 1,
} as const satisfies Challenge;

export const challenges = [
  {
    slug: "rag-citations",
    topic: "RAG",
    headline: "Right source, wrong answer. What failed?",
    description:
      "The assistant cites the right page but gives the wrong refund window. Find the first failed step, then explore a DeepLearning.AI lesson on RAG.",
    course: "Building and Evaluating Advanced RAG",
    lesson: "advanced-rag-pipeline",
    career: "ai-llm-applications",
    prompt: 1,
  },
  {
    slug: "prompt-testing",
    topic: "Prompt engineering",
    headline: "Five perfect examples. Is the prompt ready?",
    description:
      "A revised prompt works on the demo. Will it work on new cases? Choose a test and explore a DeepLearning.AI lesson on prompt iteration.",
    course: promptCourse.title,
    lesson: "prompt-iteration",
    career: "ai-design-content",
    prompt: 2,
  },
  {
    slug: "llm-latency",
    topic: "LLM inference",
    headline: "Twice the throughput. Why is it slower?",
    description:
      "Throughput doubled, but users wait longer. Decide whether to ship and explore a DeepLearning.AI lesson on benchmarking vLLM.",
    course: "Fast & Efficient LLM Inference with vLLM",
    lesson: "inference-benchmark",
    career: "ai-llm-applications",
    prompt: 2,
  },
  pythonChallenge,
] as const satisfies readonly Challenge[];

export type InterviewChallenge = (typeof challenges)[number];
// Keep existing three-day plans and group sessions in their original order.
// A coding session starts with Python and continues with RAG and prompt testing.
export function challengeRounds(first: InterviewChallenge) {
  const core = challenges.filter((item) => item.slug !== pythonChallenge.slug);
  if (first.slug === pythonChallenge.slug) return [first, ...core.slice(0, 2)];
  const index = core.findIndex((item) => item.slug === first.slug);
  return index < 0 ? [] : [...core.slice(index), ...core.slice(0, index)];
}

export function challengeFor(slug: string) {
  return challenges.find((item) => item.slug === slug);
}
export function challengeHref(item: InterviewChallenge, locale: Locale = "en") {
  const base = `/courses/challenges/${item.slug}/`;
  return locale === "en" ? base : base + locale.toLowerCase() + "/";
}
export function challengeCourseHref(
  item: InterviewChallenge,
  campaign: "interview_practice" | "study_calendar" | "study_group" = "interview_practice",
) {
  const url = new URL(courseLessons[item.lesson].path, "https://www.deeplearning.ai");
  url.search = new URLSearchParams({
    utm_source: "rolefoundry",
    utm_medium: "referral",
    utm_campaign: campaign,
    utm_content: item.slug,
  }).toString();
  return url.href;
}

// Printed QR codes point to the public deployment. Never route a fork's visitors there.
export function challengePoster(item: InterviewChallenge, locale: Locale, origin: string) {
  return origin === "https://rolefoundry.vercel.app"
    ? `/challenges/${item.slug}-${locale.toLowerCase()}.jpg`
    : null;
}
