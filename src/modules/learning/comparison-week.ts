import type { LearningCourse } from "./model";

export const comparisonWeekBudgets = [30, 60, 90] as const;
export type ComparisonWeekBudget = (typeof comparisonWeekBudgets)[number];
export type ComparisonStudyTopic = {
  skill: string;
  label: string;
  practiceHref: string;
  course?: LearningCourse;
};

function coursePracticeHref(href: string, course: LearningCourse, skill: string) {
  const [path, query] = href.split("?", 2);
  const params = new URLSearchParams(query);
  params.set("course", course.id);
  params.set("courseVersion", course.versionId);
  params.set("skill", skill);
  return `${path}?${params}`;
}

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
      practiceHref: course
        ? coursePracticeHref(topic.practiceHref, course, topic.skill)
        : topic.practiceHref,
      studyMinutes,
      practiceMinutes: minutes - studyMinutes,
      partialCourse: !!course && studyMinutes < (duration ?? Infinity),
    };
  });
}
