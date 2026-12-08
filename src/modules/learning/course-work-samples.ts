import { courseLessons, dataAnalyticsCourse, pydanticWorkflowsCourse } from "./course-lessons";
import type { LearningCourse } from "./model";
import { isReviewedDeepLearningCourse } from "./role-resources";

export const courseWorkSamples = {
  "advanced-rag-pipeline": {
    search: "Building and Evaluating Advanced RAG",
    path: courseLessons["advanced-rag-pipeline"].path,
    skill: courseLessons["advanced-rag-pipeline"].skill,
    lesson: "advanced-rag-pipeline",
  },
  "agent-evaluation": {
    search: "Evaluating AI Agents",
    path: courseLessons["agent-evaluation"].path,
    skill: courseLessons["agent-evaluation"].skill,
    lesson: "agent-evaluation",
  },
  "validate-llm-output": {
    search: pydanticWorkflowsCourse.title,
    path: courseLessons["validate-llm-output"].path,
    skill: courseLessons["validate-llm-output"].skill,
    lesson: "validate-llm-output",
  },
  "sql-analytics": {
    search: dataAnalyticsCourse.title,
    path: dataAnalyticsCourse.path,
    skill: "sql",
    lesson: undefined,
  },
} as const;

export type CourseWorkSample = keyof typeof courseWorkSamples;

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
  return (Object.keys(courseWorkSamples) as CourseWorkSample[]).find((id) => {
    const sample = courseWorkSamples[id];
    return sample.path === path && skills.includes(sample.skill);
  });
}
