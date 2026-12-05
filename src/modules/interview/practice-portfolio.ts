import { z } from "zod";
import { portfolioUrlSchema } from "../profile/model";
import { skillIdSchema } from "../skills/model";
import type { InterviewSession } from "./model";
import { sessionQuestions } from "./questions";

const source = z.object({
  sessionId: z.uuid(),
  taskIndex: z.number().int().min(0).max(5),
});
export type PracticeSource = z.infer<typeof source>;

export const practicePortfolioSchema = source.extend({
  ownerId: z.uuid(),
  url: portfolioUrlSchema,
  skill: skillIdSchema,
  courseTitle: z.string().min(1).max(200),
});
export type PracticePortfolio = z.infer<typeof practicePortfolioSchema>;

export function practicePortfolioHref(sessionId: string, taskIndex: number) {
  return `/skills/?${new URLSearchParams({ practiceSession: sessionId, practiceTask: String(taskIndex) })}#capability-evidence`;
}

export function interviewPracticeTaskId(taskIndex: number) {
  return `interview-practice-${taskIndex}`;
}

export function interviewPracticeHref(sessionId: string, taskIndex: number) {
  return `/interviews/?${new URLSearchParams({ session: sessionId })}#${interviewPracticeTaskId(taskIndex)}`;
}

export function practiceSourceFromSearch(search: string): PracticeSource | null {
  const params = new URLSearchParams(search);
  const ids = params.getAll("practiceSession");
  const indexes = params.getAll("practiceTask");
  if (ids.length !== 1 || indexes.length !== 1 || !/^[0-5]$/.test(indexes[0])) return null;
  const value = source.safeParse({ sessionId: ids[0], taskIndex: Number(indexes[0]) });
  return value.success ? value.data : null;
}

export function portfolioFromPractice(
  session: InterviewSession,
  taskIndex: number,
  ownerId: string,
) {
  if (session.state !== "completed") return null;
  const item = session.report?.plan[taskIndex];
  const course = session.report?.courses.find((entry) => entry.id === item?.courseId);
  const question = sessionQuestions(session).find(
    (entry) => entry.id === item?.answerRef.replace(/-followup$/, ""),
  );
  const value = practicePortfolioSchema.safeParse({
    sessionId: session.id,
    taskIndex,
    ownerId,
    url: session.practice[String(taskIndex)]?.evidenceUrl,
    skill: question?.skill,
    courseTitle: course?.title,
  });
  return value.success ? value.data : null;
}
