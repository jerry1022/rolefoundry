import { courseQuerySchema, type CourseQuery, type LearningCourse } from "./model";
import type { PublishedJob } from "../jobs/model";
import { requirementExerciseHref } from "../jobs/requirement-focus";
import { jobSearchLocation } from "../jobs/search-link";
import type { CourseLessonId } from "./course-lessons";
export const courseFilterKeys = ["q", "skill", "difficulty", "time"] as const;
export const courseJobLocationKey = "jobLocation";
export const courseWorkSampleKey = "workSample";
export const agentEvaluationPracticeHref = "/courses/agent-evaluation/";
export const promptBenchmarkHref = "/courses/prompt-benchmark/";
export const aiProductPilotHref = "/courses/ai-product-pilot/";
export const dataPipelineReplayHref = "/courses/data-pipeline-replay/";
export const interviewBriefingHref = "/courses/interview-briefing/";
export const interviewBriefingCaseIds = ["support-agent", "coding-agent"] as const;
export type InterviewBriefingCaseId = (typeof interviewBriefingCaseIds)[number];

export function interviewBriefingCaseId(value: unknown) {
  return interviewBriefingCaseIds.find((id) => id === value);
}

export function requirementBriefingHref(
  topic: string,
  job: Pick<PublishedJob, "id" | "versionId">,
  requirementIndex: number,
) {
  const caseId =
    topic === "agent-evaluation"
      ? "support-agent"
      : topic === "llm-regression-testing"
        ? "coding-agent"
        : undefined;
  return caseId
    ? `${requirementExerciseHref(interviewBriefingHref, job, requirementIndex)}&case=${caseId}`
    : undefined;
}

export const llmRegressionPracticeHref = "/courses/llm-regression/";
export const recommendationPracticeHref = "/courses/recommendation-review/";
export const mlMonitoringPracticeHref = "/courses/ml-monitoring/";
export const sqlJoinPracticeHref = "/courses/sql-join-check/";
export const vllmBenchmarkPracticeHref = "/courses/vllm-benchmark/";

export function courseWorkSampleHref(href: string) {
  return `${href}&${courseWorkSampleKey}=1`;
}

export function courseJobLocation(value?: string | null) {
  const location = jobSearchLocation(value);
  return location &&
    !/[;|/；｜／]|\bor\b/i.test(location) &&
    !/^(remote|worldwide|global|hybrid|anywhere)$/i.test(location)
    ? location
    : undefined;
}

export function skillCoursesHref(
  skill: string,
  postedLocation?: string | null,
  time?: CourseQuery["time"],
) {
  const params = new URLSearchParams({ skill });
  if (time) params.set("time", time);
  const location = courseJobLocation(postedLocation);
  if (location) params.set(courseJobLocationKey, location);
  return `/courses/?${params}`;
}

export function courseJobLocationFromSearch(search: string) {
  const values = new URLSearchParams(search).getAll(courseJobLocationKey);
  return values.length === 1 ? courseJobLocation(values[0]) : undefined;
}
export function courseFiltersFromSearch(search: string): CourseQuery | null {
  const params = new URLSearchParams(search);
  if (courseFilterKeys.some((key) => params.getAll(key).length > 1)) return null;
  const result = courseQuerySchema.safeParse(
    Object.fromEntries(
      courseFilterKeys.filter((key) => params.has(key)).map((key) => [key, params.get(key)]),
    ),
  );
  return result.success ? result.data : null;
}

export function coursePracticeHref(
  href: string,
  course: Pick<LearningCourse, "id" | "versionId">,
  match: string | { topic: string },
  lesson?: CourseLessonId,
) {
  const [path, query] = href.split("?", 2);
  const params = new URLSearchParams(query);
  params.set("course", course.id);
  params.set("courseVersion", course.versionId);
  if (typeof match === "string") params.set("skill", match);
  else params.set("topic", match.topic);
  if (lesson) params.set("lesson", lesson);
  return `${path}?${params}`;
}

export function publicCoursePracticeHref(
  course: Pick<LearningCourse, "id" | "versionId">,
  jobLocation?: string,
  lesson?: CourseLessonId,
) {
  const params = new URLSearchParams({ course: course.id, courseVersion: course.versionId });
  const location = courseJobLocation(jobLocation);
  if (location) params.set(courseJobLocationKey, location);
  if (lesson) params.set("lesson", lesson);
  return `/warmup/?${params}`;
}
