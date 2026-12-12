import { z } from "zod";
import type { InterviewFeedbackInput } from "./feedback";

export const warmupDraftMaxBytes = 64 * 1024;
const text = (max: number) =>
  z
    .string()
    .max(max)
    .refine(
      (value) =>
        !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value) &&
        !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(value),
    );
export const warmupFieldLabels = {
  context: "Context and constraints",
  action: "Your own actions and reasoning",
  evidence: "Outcome and supporting evidence",
  next: "One improvement for the next attempt",
} as const;
export const warmupCheckLabels = [
  "I explained my own contribution clearly.",
  "I connected my decision to a real constraint or alternative.",
  "I can support the outcome without inventing facts or numbers.",
  "I chose a concrete improvement for my next attempt.",
] as const;
const warmupContent = z
  .object({
    format: z.literal("rolefoundry-interview-warmup"),
    locale: z.enum(["en", "zh-TW", "ja"]),
    question: text(2000).min(4),
    role: z
      .object({ title: text(200), company: text(200) })
      .strict()
      .nullable(),
    fields: z
      .object({ context: text(4000), action: text(4000), evidence: text(4000), next: text(4000) })
      .strict(),
    checked: z
      .array(z.number().int().min(0).max(3))
      .max(4)
      .refine((v) => new Set(v).size === v.length),
  })
  .strict();
export const personalQuestionSchema = text(2000).min(4).refine((value) => value === value.trim());
export const portableWarmupSchema = z.discriminatedUnion("version", [
  warmupContent.extend({ version: z.literal(1) }),
  warmupContent.extend({
    version: z.literal(3),
    kind: z.literal("personal"),
    question: personalQuestionSchema,
    role: z.null(),
  }),
  warmupContent.extend({
    version: z.literal(2),
    course: z.object({ title: text(200).min(1), lesson: text(200).min(1).optional() }).strict(),
  }),
]);
export type PortableWarmup = z.infer<typeof portableWarmupSchema>;
export function warmupCourseReference(value: PortableWarmup) {
  if (value.version === 2)
    return [value.course.title, value.course.lesson].filter(Boolean).join(" · ");
}

export function warmupPracticeNotes(
  fields: PortableWarmup["fields"],
  translate: (key: string) => string,
) {
  return (Object.keys(warmupFieldLabels) as (keyof typeof warmupFieldLabels)[])
    .filter((key) => fields[key].trim())
    .map((key) => `${translate(warmupFieldLabels[key])}\n${fields[key].trim()}`)
    .join("\n\n");
}

export function serializeWarmupDraft(value: PortableWarmup) {
  const result = JSON.stringify(portableWarmupSchema.parse(value), null, 2);
  if (new TextEncoder().encode(result).byteLength > warmupDraftMaxBytes)
    throw Error("Invalid warm-up file");
  return result;
}
export function parseWarmupDraft(bytes: Uint8Array): PortableWarmup {
  try {
    if (bytes.byteLength > warmupDraftMaxBytes) throw Error();
    return portableWarmupSchema.parse(
      JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)),
    );
  } catch {
    throw Error("Invalid warm-up file");
  }
}
/** Import content only. Origin is always practice, with no IDs, authority or claimed employer feedback. */
export function warmupFeedbackDraft(
  value: PortableWarmup,
  translate: (key: string) => string,
): InterviewFeedbackInput {
  const sections = (keys: (keyof typeof warmupFieldLabels)[]) =>
    keys.map((key) => `${translate(warmupFieldLabels[key])}\n${value.fields[key]}`).join("\n\n");
  return {
    title: value.role?.title ?? "",
    company: value.role?.company ?? "",
    question: value.question,
    originalAnswer: sections(["context", "action", "evidence"]),
    feedback:
      sections(["next"]) +
      "\n\n" +
      warmupCheckLabels
        .map((label, i) => `${value.checked.includes(i) ? "[x]" : "[ ]"} ${translate(label)}`)
        .join("\n"),
    interviewDate: null,
    origin: "practice",
  };
}
