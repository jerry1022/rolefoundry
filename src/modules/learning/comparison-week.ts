import type { LearningCourse } from "./model";

export const comparisonWeekBudgets = [30, 60, 90] as const;
export type ComparisonWeekBudget = (typeof comparisonWeekBudgets)[number];
export type ComparisonStudyTopic = {
  skill: string;
  label: string;
  practiceHref: string;
  course?: LearningCourse;
};

/** Follow the role coverage order. Keep a half-session for hands-on work. */
export function planComparisonWeek(
  topics: readonly ComparisonStudyTopic[],
  budget: ComparisonWeekBudget,
) {
  const selected = topics.slice(0, budget / 30);
  const perTopic = Math.floor(budget / Math.max(1, selected.length));
  const studied = new Set<string>();
  return selected.map((topic, i) => {
    const minutes = perTopic + Number(i < budget % selected.length);
    const course = topic.course && !studied.has(topic.course.id) ? topic.course : undefined;
    const duration = course?.officialMinutes ?? course?.editorialMinutes;
    const studyMinutes = course ? Math.min(duration ?? Infinity, Math.floor(minutes / 2)) : 0;
    if (course) studied.add(course.id);
    return {
      ...topic,
      course,
      studyMinutes,
      practiceMinutes: minutes - studyMinutes,
      partialCourse: !!course && studyMinutes < (duration ?? Infinity),
    };
  });
}
