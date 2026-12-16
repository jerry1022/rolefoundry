import type { Locale } from "../../lib/i18n";
import { courseLessons, type CourseLessonId } from "./course-lessons";
import {
  agentEvaluationPracticeHref,
  llmRegressionPracticeHref,
  sqlJoinPracticeHref,
} from "./course-links";
import { promptCourse } from "./prompt-benchmark";
import { challengeFor, challengeHref, type InterviewChallenge } from "./interview-challenges";

/** On-site clicks and copied course links stay distinct in provider analytics. */
export const courseTrailCampaigns = ["course_trail", "shared_course"] as const;
export type CourseTrailCampaign = (typeof courseTrailCampaigns)[number];

type ExerciseLabel =
  | "Practice evaluating AI agents"
  | "Practice validating a SQL join"
  | "Practice LLM regression testing";

interface CourseTrail {
  slug: string;
  lesson: CourseLessonId;
  course: string;
  hook: string;
  detail: string;
  proof: string;
  practice:
    | { kind: "challenge"; slug: InterviewChallenge["slug"] }
    | { kind: "exercise"; href: string; label: ExerciseLabel };
}

// Editorial questions only. Lesson titles and official URLs come from courseLessons.
export const courseTrails = [
  {
    slug: "rag-citations",
    lesson: "advanced-rag-pipeline",
    course: "Building and Evaluating Advanced RAG",
    hook: "The citation is right. Why is the answer wrong?",
    detail:
      "A RAG assistant quotes the right page and still names the wrong refund window. Study the official lesson, then decide which step failed.",
    proof: "After the lesson, trace one unsupported claim from retrieval to the final answer.",
    practice: { kind: "challenge", slug: "rag-citations" },
  },
  {
    slug: "prompt-testing",
    lesson: "prompt-iteration",
    course: promptCourse.title,
    hook: "Five examples pass. Is the prompt ready?",
    detail:
      "A revised prompt works on the demo set. Study how to iterate, then pick a test that can show a regression.",
    proof: "After the lesson, explain why repeating the same five examples is not enough evidence.",
    practice: { kind: "challenge", slug: "prompt-testing" },
  },
  {
    slug: "llm-latency",
    lesson: "inference-benchmark",
    course: "Fast & Efficient LLM Inference with vLLM",
    hook: "Throughput doubled. Would you ship?",
    detail:
      "Tokens per second went up, and people wait longer for the first token. Study the benchmarking lesson, then defend the release with two metrics.",
    proof: "After the lesson, name which number improved and which limit the release still missed.",
    practice: { kind: "challenge", slug: "llm-latency" },
  },
  {
    slug: "agent-evals",
    lesson: "agent-evaluation",
    course: "Evaluating AI Agents",
    hook: "The agent finished. Did it do the right work?",
    detail:
      "A tool trace can look complete and still miss the task. Study how to structure an evaluation, then find the first wrong step.",
    proof:
      "After the lesson, point to the first failed step instead of judging only the final message.",
    practice: {
      kind: "exercise",
      href: agentEvaluationPracticeHref,
      label: "Practice evaluating AI agents",
    },
  },
  {
    slug: "sql-rows",
    lesson: "sql-database-connection",
    course: "Building Your Own Database Agent",
    hook: "The query returned rows. Are they the right rows?",
    detail:
      "A join can double-count customers and still look tidy. Study the database-agent lesson, then catch the duplicate rows.",
    proof:
      "After the lesson, explain which key failed to match and what the count should have been.",
    practice: {
      kind: "exercise",
      href: sqlJoinPracticeHref,
      label: "Practice validating a SQL join",
    },
  },
  {
    slug: "llm-regression",
    lesson: "model-graded-evals",
    course: "Automated Testing for LLMOps",
    hook: "Three bugs are fixed. What got worse?",
    detail:
      "A change looks better on the cases you watched. Study model-graded evals, then check for a regression you did not expect.",
    proof: "After the lesson, name one case that got worse and how you would catch the next one.",
    practice: {
      kind: "exercise",
      href: llmRegressionPracticeHref,
      label: "Practice LLM regression testing",
    },
  },
] as const satisfies readonly CourseTrail[];

export type PublishedCourseTrail = (typeof courseTrails)[number];

/** The three one-minute questions. The full index still lists every trail. */
export const featuredCourseTrails = courseTrails.filter(
  (trail) => trail.practice.kind === "challenge",
);

export function courseTrailFor(slug: string) {
  return courseTrails.find((trail) => trail.slug === slug);
}

export function courseTrailForUrl(value: string) {
  let page: URL;
  try {
    page = new URL(value);
  } catch {
    return;
  }
  if (page.origin !== "https://www.deeplearning.ai" || page.username || page.password) return;
  const path = page.pathname.replace(/\/$/, "");
  return courseTrails.find((trail) => courseLessons[trail.lesson].path === path);
}

export function courseTrailHref(trail: PublishedCourseTrail, locale: Locale = "en") {
  const base = `/courses/trails/${trail.slug}/`;
  return locale === "en" ? base : `${base}${locale.toLowerCase()}/`;
}

export function courseTrailIndexHref(locale: Locale = "en") {
  return locale === "en" ? "/courses/trails/" : `/courses/trails/${locale.toLowerCase()}/`;
}

export function courseTrailLocale(language?: string): Locale | null {
  if (language === undefined) return "en";
  if (language === "zh-tw") return "zh-TW";
  if (language === "ja") return "ja";
  return null;
}

export function courseTrailOfficialUrl(trail: PublishedCourseTrail) {
  return new URL(courseLessons[trail.lesson].path, "https://www.deeplearning.ai").href;
}

export function courseTrailCourseHref(trail: PublishedCourseTrail, campaign: CourseTrailCampaign) {
  const url = new URL(courseTrailOfficialUrl(trail));
  url.search = new URLSearchParams({
    utm_source: "rolefoundry",
    utm_medium: "referral",
    utm_campaign: campaign,
    utm_content: trail.slug,
  }).toString();
  return url.href;
}

export function courseTrailPracticeHref(trail: PublishedCourseTrail, locale: Locale = "en") {
  if (trail.practice.kind === "exercise") return trail.practice.href;
  const challenge = challengeFor(trail.practice.slug);
  return challenge ? challengeHref(challenge, locale) : courseTrailHref(trail, locale);
}
