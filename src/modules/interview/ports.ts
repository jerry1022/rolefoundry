import type { InterviewSession, InterviewReport, Feedback, CourseCoverage } from "./model";
import type { z } from "zod";
import type { startSchema, saveSchema, practiceUpdateSchema } from "./model";
import type { LearningCourse } from "../learning/model";
export interface InterviewRepository {
  list(): Promise<InterviewSession[]>;
  find(id: string): Promise<InterviewSession>;
  create(input: z.infer<typeof startSchema>, key: string): Promise<InterviewSession>;
  save(id: string, input: z.infer<typeof saveSchema>): Promise<InterviewSession>;
  practice(id: string, input: z.infer<typeof practiceUpdateSchema>): Promise<InterviewSession>;
  seal(id: string, revision: number): Promise<InterviewSession>;
  delete(id: string): Promise<void>;
  claim(
    id: string,
    owner: string,
    creditMode?: "sandbox" | "live",
  ): Promise<{ completed: true } | { session: InterviewSession; taskId: string; token: string }>;
  settle(
    id: string,
    owner: string,
    token: string,
    report: InterviewReport | null,
    metadata: unknown,
    code: string | null,
  ): Promise<boolean>;
}
export interface InterviewAnalyzer {
  enabled(): boolean;
  analyze(
    session: InterviewSession,
    owner: string,
    taskId: string,
    signal: AbortSignal,
  ): Promise<{
    feedback: Feedback | null;
    provider: string | null;
    model: string | null;
    code: string | null;
    metadata: unknown;
  }>;
}
export interface InterviewCourses {
  list(
    skills: readonly string[],
    signal: AbortSignal,
  ): Promise<{ courses: LearningCourse[]; coverage: CourseCoverage }>;
}
