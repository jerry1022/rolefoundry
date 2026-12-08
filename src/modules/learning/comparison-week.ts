import type { LearningCourse } from "./model";
import { coursePracticeHref } from "./course-links";
import { courseLessons, matchingCourseLesson } from "./course-lessons";

export const comparisonWeekBudgets = [30, 60, 90] as const;
export type ComparisonWeekBudget = (typeof comparisonWeekBudgets)[number];
export type ComparisonStudyTopic = {
  skill: string;
  label: string;
  practiceHref: string;
  course?: LearningCourse;
  courses?: readonly LearningCourse[];
  courseTopic?: string;
  coverage?: { required: number; total: number };
};

function studyCourse(
  topic: ComparisonStudyTopic,
  studied: ReadonlySet<string>,
  studyBudget: number,
) {
  const courses = topic.courses ?? (topic.course ? [topic.course] : []);
  function rank(course: LearningCourse) {
    const duration = course.officialMinutes ?? course.editorialMinutes ?? Infinity;
    const chapter = matchingCourseLesson(course.url, topic.skill);
    const minutes = chapter ? courseLessons[chapter].minutes : Infinity;
    return minutes <= studyBudget ? minutes : duration;
  }
  return courses
    .filter((course) => !studied.has(course.id))
    .reduce<LearningCourse | undefined>(
      (best, course) => (!best || rank(course) < rank(best) ? course : best),
      undefined,
    );
}

/** Follow the role coverage order. Keep a half-session for hands-on work. */
export function planComparisonWeek(
  topics: readonly ComparisonStudyTopic[],
  budget: ComparisonWeekBudget,
  focusSkill?: string,
) {
  const focusIndex = focusSkill ? topics.findIndex((topic) => topic.skill === focusSkill) : -1;
  const ordered =
    focusIndex > 0
      ? [topics[focusIndex], ...topics.slice(0, focusIndex), ...topics.slice(focusIndex + 1)]
      : topics;
  const selected = ordered.slice(0, budget / 30);
  const perTopic = Math.floor(budget / Math.max(1, selected.length));
  const studied = new Set<string>();
  return selected.map((topic, i) => {
    const minutes = perTopic + Number(i < budget % selected.length);
    const studyBudget = Math.floor(minutes / 2);
    const course = studyCourse(topic, studied, studyBudget);
    const duration = course?.officialMinutes ?? course?.editorialMinutes;
    const chapter = course && matchingCourseLesson(course.url, topic.skill);
    const lesson =
      chapter && courseLessons[chapter].minutes <= studyBudget ? courseLessons[chapter] : undefined;
    const studyMinutes =
      lesson?.minutes ?? (course ? Math.min(duration ?? Infinity, studyBudget) : 0);
    if (course) studied.add(course.id);
    return {
      ...topic,
      course,
      ...(chapter && lesson ? { lesson, lessonId: chapter } : {}),
      practiceHref: course
        ? coursePracticeHref(
            topic.practiceHref,
            course,
            topic.courseTopic ? { topic: topic.courseTopic } : topic.skill,
            lesson ? chapter : undefined,
          )
        : topic.practiceHref,
      studyMinutes,
      practiceMinutes: minutes - studyMinutes,
      partialCourse: !!course && studyMinutes < (duration ?? Infinity),
    };
  });
}
