import { courseLessons, matchingCourseLesson } from "./course-lessons";
import type { LearningCourse } from "./model";
import { isReviewedDeepLearningCourse } from "./role-resources";

export const courseWorkSamples = {
  "advanced-rag-pipeline": { search: "Building and Evaluating Advanced RAG" },
  "agent-evaluation": { search: "Evaluating AI Agents" },
} as const;

export type CourseWorkSample = keyof typeof courseWorkSamples;

export function courseWorkSample(course: LearningCourse): CourseWorkSample | undefined {
  if (!isReviewedDeepLearningCourse(course)) return;
  for (const id of Object.keys(courseWorkSamples) as CourseWorkSample[]) {
    const { skill } = courseLessons[id];
    if (course.skills.includes(skill) && matchingCourseLesson(course.url, skill) === id) return id;
  }
}
