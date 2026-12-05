import { z } from "zod";
import {
  portableWarmupSchema,
  parseWarmupDraft,
  warmupDraftMaxBytes,
  warmupFeedbackDraft,
  type PortableWarmup,
} from "./portable-warmup";

export const practiceReviewLabels = {
  clarity: "What was clear, and what needs explaining?",
  evidence: "Which claim needs an example or stronger evidence?",
  next: "What should the next attempt improve?",
} as const;
export const practiceReviewCommentLimit = 800;
const comment = z
  .string()
  .max(practiceReviewCommentLimit)
  .refine(
    (value) =>
      !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value) &&
      !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(value),
  );
const reviewSchema = z
  .object({
    format: z.literal("rolefoundry-practice-review"),
    version: z.literal(1),
    locale: z.enum(["en", "zh-TW", "ja"]),
    warmup: portableWarmupSchema,
    comments: z
      .object({ clarity: comment, evidence: comment, next: comment })
      .strict()
      .refine((value) => Object.values(value).some((v) => v.trim())),
  })
  .strict();
export type PortablePracticeReview = z.infer<typeof reviewSchema>;
export type PracticeFile = PortableWarmup | PortablePracticeReview;

export function serializePracticeReview(value: PortablePracticeReview) {
  const result = JSON.stringify(reviewSchema.parse(value), null, 2);
  if (new TextEncoder().encode(result).byteLength > warmupDraftMaxBytes)
    throw Error("Invalid practice review file");
  return result;
}
export function parsePracticeReview(bytes: Uint8Array): PortablePracticeReview {
  try {
    if (bytes.byteLength > warmupDraftMaxBytes) throw Error();
    return reviewSchema.parse(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)));
  } catch {
    throw Error("Invalid practice review file");
  }
}
export function parsePracticeFile(bytes: Uint8Array): PracticeFile {
  try {
    return parsePracticeReview(bytes);
  } catch {
    return parseWarmupDraft(bytes);
  }
}
export function practiceFileWarmup(value: PracticeFile): PortableWarmup {
  return value.format === "rolefoundry-practice-review" ? value.warmup : value;
}
/** Reader comments are unverified practice content, never employer provenance or authority. */
export function practiceFileFeedbackDraft(value: PracticeFile, t: (key: string) => string) {
  const draft = warmupFeedbackDraft(practiceFileWarmup(value), t);
  if (value.format === "rolefoundry-practice-review") {
    draft.feedback +=
      "\n\n" +
      t("Reader feedback (unverified)") +
      "\n\n" +
      Object.entries(practiceReviewLabels)
        .map(
          ([key, label]) =>
            `${t(label)}\n${value.comments[key as keyof typeof practiceReviewLabels]}`,
        )
        .join("\n\n");
  }
  return draft;
}
