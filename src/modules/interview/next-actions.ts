import {
  courseLessons,
  matchingCourseLesson,
  type CourseLessonId,
} from "../learning/course-lessons";

import type { InterviewReport, InterviewSession } from "./model";

export function practiceLessonId(
  item: InterviewReport["plan"][number],
  course?: InterviewReport["courses"][number],
) {
  const { lesson } = item;
  if (course && lesson && matchingCourseLesson(course.url, courseLessons[lesson].skill) === lesson)
    return lesson;
  return undefined;
}

export function lessonBenchmark(lessonId?: CourseLessonId) {
  if (lessonId === "prompt-iteration") return "prompt";
  if (lessonId === "inference-benchmark") return "inference";
}

export function interviewPracticeWorkshop(skill?: string, lessonId?: CourseLessonId) {
  const benchmark = lessonBenchmark(lessonId);
  if (benchmark) return benchmark;
  // These have their own exercise in the course warmup.
  if (
    lessonId === "rag-query-routing" ||
    lessonId === "answer-guardrail" ||
    lessonId === "data-agent-observations"
  )
    return undefined;
  if (lessonId === "model-graded-evals") return "regression";
  const lessonSkill = lessonId && courseLessons[lessonId].skill;
  if (lessonSkill === "rag") return "rag";
  if (lessonSkill === "evaluation") return "agent";
  if (skill === "rag") return "rag";
  if (skill === "evaluation") return "agent";
  return undefined;
}

export type PracticeAction = { session: InterviewSession; due: number } & (
  | { kind: "continue" | "report"; index?: never }
  | { kind: "practice"; index: number; item: InterviewReport["plan"][number] }
);

export function reportStudyForAnswer(report: InterviewReport, answerRef: string) {
  for (const [index, item] of report.plan.entries()) {
    if (item.answerRef !== answerRef || !item.studyMinutes || !item.courseId) continue;
    const course = report.courses.find(({ id }) => id === item.courseId);
    if (!course) continue;
    const lessonId = practiceLessonId(item, course);
    const lesson = lessonId && courseLessons[lessonId];
    return { index, course, lesson, minutes: item.studyMinutes };
  }
}

export function reportPracticeSchedule(session: InterviewSession) {
  const { report } = session;
  if (!report) return [];

  return report.plan
    .map((item, index) => {
      const nextDue = session.practice[String(index)]?.nextDue;
      const due = nextDue
        ? Date.parse(nextDue)
        : Date.parse(report.generatedAt) + (item.week - 1) * 7 * 86400000;
      return { session, kind: "practice" as const, index, item, due };
    })
    .filter((action) => Number.isFinite(action.due))
    .sort((a, b) => a.due - b.due || a.index - b.index);
}

export function dueInterviewActions(
  sessions: readonly InterviewSession[],
  now: number,
): PracticeAction[] {
  const actions: PracticeAction[] = [];
  for (const session of sessions) {
    const { report } = session;
    if (session.state === "active")
      actions.push({ session, kind: "continue", due: Date.parse(session.created_at) });
    else if (!report && session.attempts < 3)
      actions.push({ session, kind: "report", due: Date.parse(session.created_at) });
    else if (report) actions.push(...reportPracticeSchedule(session).filter((a) => a.due <= now));
  }
  return actions.sort(
    (a, b) =>
      a.due - b.due ||
      a.session.id.localeCompare(b.session.id) ||
      (a.index ?? -1) - (b.index ?? -1),
  );
}

/** A bounded queue for the interview workspace. */
export function nextPracticeActions(
  sessions: readonly InterviewSession[],
  now: number,
): PracticeAction[] {
  return dueInterviewActions(sessions, now).slice(0, 3);
}
