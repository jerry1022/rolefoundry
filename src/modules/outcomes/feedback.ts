import { z } from "zod";
import { questionIds, reviewSchema } from "../interview/model";
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((v) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v));
export const interviewFeedbackInput = z
  .object({
    company: text(200),
    title: text(200).min(1),
    question: text(2000).min(4),
    originalAnswer: text(4000),
    feedback: text(4000),
    interviewDate: z.iso
      .date()
      .refine((v) => v >= "2000-01-01" && v <= "2100-12-31")
      .nullable(),
    origin: z.enum(["real", "practice"]),
  })
  .strict();
export type InterviewFeedbackInput = z.infer<typeof interviewFeedbackInput>;
export const interviewFeedbackEdit = z
  .object({
    expectedRevision: z.number().int().positive(),
    reflection: text(3000),
    nextAnswer: text(4000),
    reviewed: z.boolean(),
  })
  .strict();
export type InterviewFeedbackEdit = z.infer<typeof interviewFeedbackEdit>;
export const feedbackPracticeInput = z
  .object({
    expectedRevision: z.number().int().positive(),
    questionId: z.enum(questionIds),
    locale: z.enum(["en", "zh-TW", "ja"]),
    level: z.enum(["junior", "mid", "senior"]),
    weeklyHours: z.number().min(1).max(10),
  })
  .strict();
export type FeedbackPracticeInput = z.infer<typeof feedbackPracticeInput>;
export const interviewFeedbackRecord = interviewFeedbackInput
  .extend({
    id: z.uuid(),
    ownerId: z.uuid(),
    revision: z.number().int().positive(),
    reflection: z.string().max(3000),
    nextAnswer: z.string().max(4000),
    reviewed: z.boolean(),
    createdAt: z.string(),
    practices: z
      .array(
        z
          .object({
            id: z.uuid(),
            questionId: z.enum(questionIds),
            state: z.enum(["active", "sealed", "generating", "completed"]),
            answer: z.string().max(4000),
            reviews: z.array(reviewSchema).max(10),
            createdAt: z.string(),
          })
          .strict(),
      )
      .max(50),
  })
  .strict();
export type InterviewFeedbackRecord = z.infer<typeof interviewFeedbackRecord>;
export const feedbackPageSchema = z
  .object({ ownerId: z.uuid(), data: z.array(interviewFeedbackRecord).max(50) })
  .strict();
export type FeedbackPage = z.infer<typeof feedbackPageSchema>;
export const feedbackPracticeResult = z
  .object({ record: interviewFeedbackRecord, sessionId: z.uuid() })
  .strict();
