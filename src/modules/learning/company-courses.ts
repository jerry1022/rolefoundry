import { matchingCourseLesson } from "./course-lessons";
import type { LearningCourse } from "./model";

// The public course lookup already filtered by provider, availability and skill.
// Prefer overlap with this opening, then a specific lesson, then catalog order.
export function companyCourseChoices(
  courses: LearningCourse[],
  skill: string,
  required: readonly { skill: string }[],
) {
  const tags = new Set(required.map((row) => row.skill));
  return courses
    .filter((course) => course.skills.includes(skill))
    .map((course) => ({
      course,
      lesson: matchingCourseLesson(course.url, skill),
      overlap: [skill, ...course.skills.filter((key) => key !== skill && tags.has(key))],
    }))
    .sort((a, b) => b.overlap.length - a.overlap.length || Number(!!b.lesson) - Number(!!a.lesson));
}
