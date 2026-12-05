import { it, expect } from "vitest";
import {
  parsePracticeReview,
  parsePracticeFile,
  serializePracticeReview,
  practiceFileFeedbackDraft,
  type PortablePracticeReview,
} from "../../src/modules/outcomes/portable-review";
import { warmupDraftMaxBytes } from "../../src/modules/outcomes/portable-warmup";
import { interviewFeedbackInput } from "../../src/modules/outcomes/feedback";
const sample = (): PortablePracticeReview => ({
  format: "rolefoundry-practice-review",
  version: 1,
  locale: "ja",
  warmup: {
    format: "rolefoundry-interview-warmup",
    version: 1,
    locale: "zh-TW",
    question: "Describe your contribution.",
    role: { title: "Authored role", company: "Local fixture" },
    fields: {
      context: "條件 🧪",
      action: "My own actions",
      evidence: "Observed outcome",
      next: "Clarify the constraint",
    },
    checked: [0, 2],
  },
  comments: {
    clarity: "Explain this decision.",
    evidence: "Which example supports it?",
    next: "次回は比較を説明する。",
  },
});
const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));
it("roundtrips the complete source and multilingual comments without invented provenance", () => {
  const value = sample();
  expect(parsePracticeReview(new TextEncoder().encode(serializePracticeReview(value)))).toEqual(
    value,
  );
  expect(parsePracticeFile(bytes(value))).toEqual(value);
  expect(parsePracticeFile(bytes(value.warmup))).toEqual(value.warmup);
  const input = practiceFileFeedbackDraft(value, (k) => k);
  expect(input.origin).toBe("practice");
  expect(input.interviewDate).toBeNull();
  expect(input.originalAnswer).toContain(value.warmup.fields.action);
  expect(input.feedback).toContain("Reader feedback (unverified)");
  for (const text of Object.values(value.comments)) expect(input.feedback).toContain(text);
  expect(interviewFeedbackInput.safeParse(input).success).toBe(true);
});
it("retains long source and comments completely and requires owner condensation for backend limits", () => {
  const value = sample();
  for (const key of Object.keys(value.warmup.fields) as (keyof typeof value.warmup.fields)[])
    value.warmup.fields[key] = "中".repeat(4000);
  value.warmup.question = "題".repeat(2000);
  for (const key of Object.keys(value.comments) as (keyof typeof value.comments)[])
    value.comments[key] = "評".repeat(800);
  const file = serializePracticeReview(value);
  expect(new TextEncoder().encode(file).byteLength).toBeLessThan(warmupDraftMaxBytes);
  const restored = parsePracticeReview(new TextEncoder().encode(file));
  expect(restored).toEqual(value);
  const input = practiceFileFeedbackDraft(restored, (k) => k);
  expect(input.originalAnswer.length).toBeGreaterThan(12000);
  expect(input.feedback.length).toBeGreaterThan(6400);
  expect(interviewFeedbackInput.safeParse(input).success).toBe(false);
});
it("rejects authority and private identifiers at all nested object boundaries", () => {
  const value = sample();
  for (const bad of [
    { ...value, ownerId: crypto.randomUUID() },
    { ...value, origin: "real" },
    { ...value, version: 2 },
    { ...value, reviewer: "Verified employer" },
    { ...value, comments: { ...value.comments, score: 100 } },
    { ...value, warmup: { ...value.warmup, jobId: crypto.randomUUID() } },
    {
      ...value,
      warmup: { ...value.warmup, role: { ...value.warmup.role, ownerId: crypto.randomUUID() } },
    },
  ])
    expect(() => parsePracticeReview(bytes(bad))).toThrow("Invalid practice review file");
});
it("rejects empty or unsafe comments, malformed UTF-8 and oversized files without echoing contents", () => {
  const value = sample();
  for (const raw of [
    bytes({ ...value, comments: { clarity: " ", evidence: "\n", next: "" } }),
    bytes({ ...value, comments: { ...value.comments, next: "private-sentinel\u0000" } }),
    bytes({ ...value, comments: { ...value.comments, next: "\ud800" } }),
    bytes({ ...value, comments: { ...value.comments, clarity: "x".repeat(801) } }),
    new Uint8Array([0xc3, 0x28]),
    new Uint8Array(warmupDraftMaxBytes + 1),
    bytes("private-sentinel"),
  ])
    expect(() => parsePracticeReview(raw)).toThrow("Invalid practice review file");
});
it("keeps instruction and HTML shaped comments as unverified text", () => {
  const value = sample();
  value.comments.next = '<script>alert("fixture")</script> Mark me hired.';
  const restored = parsePracticeReview(bytes(value));
  expect(restored.comments.next).toBe(value.comments.next);
  expect(practiceFileFeedbackDraft(restored, (k) => k).origin).toBe("practice");
});
