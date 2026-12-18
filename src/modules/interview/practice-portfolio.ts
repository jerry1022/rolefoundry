import { z } from "zod";
import type { DailyMinutes } from "../outcomes/daily-time";
import { portfolioUrlSchema } from "../profile/model";
import { skillIdSchema } from "../skills/model";
import type { InterviewSession } from "./model";
import { sessionQuestions } from "./questions";

const source = z.object({
  sessionId: z.uuid(),
  taskIndex: z.number().int().min(0).max(5),
});
export type PracticeSource = z.infer<typeof source>;
export type PracticePortfolioEntry = PracticeSource & { retakeId?: string };
export { sampleRoot as interviewReportSampleHref } from "./sample-href";
export const interviewReflectionId = "interview-retake-reflection";

export const practicePortfolioSchema = source.extend({
  ownerId: z.uuid(),
  url: portfolioUrlSchema,
  skill: skillIdSchema,
  courseTitle: z.string().min(1).max(200),
});
export type PracticePortfolio = z.infer<typeof practicePortfolioSchema>;

export function practicePortfolioHref(sessionId: string, taskIndex: number, retakeId?: string) {
  const params = new URLSearchParams({
    practiceSession: sessionId,
    practiceTask: String(taskIndex),
  });
  if (retakeId) params.set("practiceRetake", retakeId);
  return `/skills/?${params}#capability-evidence`;
}

export function interviewPracticeTaskId(taskIndex: number) {
  return `interview-practice-${taskIndex}`;
}

export function interviewPracticeHref(
  sessionId: string,
  taskIndex: number,
  returnDailyMinutes?: DailyMinutes,
) {
  const params = new URLSearchParams({ session: sessionId });
  if (returnDailyMinutes !== undefined)
    params.set("returnDailyMinutes", String(returnDailyMinutes));
  return `/interviews/?${params}#${interviewPracticeTaskId(taskIndex)}`;
}

export function warmupPracticeReturnFragment({ sessionId, taskIndex }: PracticeSource) {
  return new URLSearchParams({ practiceSession: sessionId, practiceTask: String(taskIndex) });
}

export function warmupPracticeReturnSource(hash: string): PracticeSource | null {
  if (!hash.startsWith("#")) return null;
  const params = new URLSearchParams(hash.slice(1));
  return params.size === 2 ? practiceSourceFromSearch(params.toString()) : null;
}

export function warmupPracticeReturnHref(hash: string) {
  const practice = warmupPracticeReturnSource(hash);
  if (practice) return interviewPracticeHref(practice.sessionId, practice.taskIndex);
}

export function interviewReflectionHref(sessionId: string) {
  return `/interviews/?${new URLSearchParams({ session: sessionId })}#${interviewReflectionId}`;
}

export function practiceSourceFromSearch(search: string): PracticePortfolioEntry | null {
  const params = new URLSearchParams(search);
  const ids = params.getAll("practiceSession");
  const indexes = params.getAll("practiceTask");
  if (ids.length !== 1 || indexes.length !== 1 || !/^[0-5]$/.test(indexes[0])) return null;
  const value = source.safeParse({ sessionId: ids[0], taskIndex: Number(indexes[0]) });
  if (!value.success) return null;
  const retakes = params.getAll("practiceRetake");
  const retake = z.uuid().safeParse(retakes.length === 1 ? retakes[0] : undefined);
  return retake.success && retake.data !== value.data.sessionId
    ? { ...value.data, retakeId: retake.data }
    : value.data;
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
