import type { PublishedJob } from "../jobs/model";
import { requirementExerciseHref } from "../jobs/requirement-focus";
import {
  courseLessons,
  dataAnalyticsCourse,
  pydanticWorkflowsCourse,
  pytorchCourse,
} from "./course-lessons";
import type { LearningCourse } from "./model";
import { isReviewedDeepLearningCourse, requirementMatchesCourseTopic } from "./role-resources";

export const courseWorkSamples = {
  "advanced-rag-pipeline": {
    topic: "rag-evaluation",
    search: "Building and Evaluating Advanced RAG",
    path: courseLessons["advanced-rag-pipeline"].path,
    skill: courseLessons["advanced-rag-pipeline"].skill,
    lesson: "advanced-rag-pipeline",
  },
  "agent-evaluation": {
    topic: "agent-evaluation",
    search: "Evaluating AI Agents",
    path: courseLessons["agent-evaluation"].path,
    skill: courseLessons["agent-evaluation"].skill,
    lesson: "agent-evaluation",
  },
  "validate-llm-output": {
    topic: "structured-llm-outputs",
    search: pydanticWorkflowsCourse.title,
    path: courseLessons["validate-llm-output"].path,
    skill: courseLessons["validate-llm-output"].skill,
    lesson: "validate-llm-output",
  },
  "pytorch-classifier": {
    topic: "pytorch",
    search: pytorchCourse.title,
    path: pytorchCourse.path,
    skill: "evaluation",
    lesson: undefined,
  },
  "sql-analytics": {
    topic: "sql-analytics",
    search: dataAnalyticsCourse.title,
    path: dataAnalyticsCourse.path,
    skill: "sql",
    lesson: undefined,
  },
  "feature-validation": {
    topic: "feature-validation",
    search: "Spec-Driven Development with Coding Agents",
    path: courseLessons["feature-validation"].path,
    skill: courseLessons["feature-validation"].skill,
    lesson: "feature-validation",
  },
  "python-csv": {
    topic: "python-files",
    search: "AI Python for Beginners",
    path: courseLessons["python-file-handling"].path,
    skill: "python",
    lesson: "python-file-handling",
  },
} as const;

export type CourseWorkSample = keyof typeof courseWorkSamples;

export const courseWorkSampleIds = Object.keys(courseWorkSamples) as CourseWorkSample[];
export const courseProjectPickerAnchor = "interview-projects";
export const courseProjectPickerHref = `/courses/#${courseProjectPickerAnchor}`;

export function courseWorkSampleId(value: string): CourseWorkSample | undefined {
  return courseWorkSampleIds.find((id) => id === value);
}

export function courseWorkSamplePageHref(id: CourseWorkSample) {
  return `/courses/practice/${id}/`;
}

export function courseWorkSampleCatalogHref(id: CourseWorkSample) {
  return `/courses/?${new URLSearchParams({ q: courseWorkSamples[id].search })}`;
}

export function courseWorkSamplesForRequirement(
  requirement: Pick<PublishedJob["requirements"][number], "text">,
) {
  return courseWorkSampleIds.filter((id) =>
    requirementMatchesCourseTopic(requirement, courseWorkSamples[id].topic),
  );
}

export function courseWorkSampleForRequirement(requirement: PublishedJob["requirements"][number]) {
  return courseWorkSamplesForRequirement(requirement)[0];
}

export function courseWorkSampleRequirementHref(
  id: CourseWorkSample,
  job: Pick<PublishedJob, "id" | "versionId">,
  index: number,
) {
  return requirementExerciseHref(courseWorkSamplePageHref(id), job, index);
}

export function courseWorkSample(course: LearningCourse): CourseWorkSample | undefined {
  if (isReviewedDeepLearningCourse(course))
    return matchingCourseWorkSample(course.url, course.skills);
}

export function matchingCourseWorkSample(url: string, skills: readonly string[]) {
  let page: URL;
  try {
    page = new URL(url);
  } catch {
    return;
  }
  if (page.origin !== "https://www.deeplearning.ai" || page.username || page.password) return;
  const path = page.pathname.replace(/\/$/, "");
  return courseWorkSampleIds.find((id) => {
    const sample = courseWorkSamples[id];
    return sample.path === path && skills.includes(sample.skill);
  });
}
