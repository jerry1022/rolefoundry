import { it, expect } from "vitest";
import {
  parseWarmupDraft,
  serializeWarmupDraft,
  warmupCourseReference,
  warmupFeedbackDraft,
  warmupDraftMaxBytes,
  type PortableWarmup,
} from "../../src/modules/outcomes/portable-warmup";
import { interviewFeedbackInput } from "../../src/modules/outcomes/feedback";
const sample = (): PortableWarmup => ({
  format: "rolefoundry-interview-warmup",
  version: 1,
  locale: "zh-TW",
  question: "Describe your own contribution.",
  role: { title: "Authored role", company: "Local fixture" },
  fields: {
    context: '條件 🧪\nA quoted "constraint"',
    action: "I tested alternatives.",
    evidence: "Observed result; no invented metric.",
    next: "Clarify the trade-off.",
  },
  checked: [0, 2],
});
const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));
it("roundtrips course context in version two while keeping version one readable", () => {
  const old = sample();
  expect(warmupCourseReference(parseWarmupDraft(bytes(old)))).toBeUndefined();
  const newer = {
    ...old,
    version: 2 as const,
    course: { title: "An authored example course", lesson: "An authored unit" },
  };
  const file = serializeWarmupDraft(newer);
  const restored = parseWarmupDraft(new TextEncoder().encode(file));
  expect(restored).toEqual(newer);
  expect(warmupCourseReference(restored)).toBe("An authored example course · An authored unit");
  expect(() =>
    parseWarmupDraft(bytes({ ...newer, course: { ...newer.course, sourceId: "forged" } })),
  ).toThrow("Invalid warm-up file");
});
it("roundtrips multilingual practice content without authority identifiers", () => {
  const v = sample(),
    file = serializeWarmupDraft(v);
  expect(parseWarmupDraft(new TextEncoder().encode(file))).toEqual(v);
  expect(file).not.toContain("ownerId");
  expect(file).not.toContain("sourceId");
});
it("keeps practice origin, all answer sections and explicit self-checks when preparing the editable form", () => {
  const v = sample(),
    draft = warmupFeedbackDraft(v, (k) => k);
  expect(draft.origin).toBe("practice");
  expect(draft.interviewDate).toBeNull();
  expect(draft.title).toBe(v.role!.title);
  for (const key of ["context", "action", "evidence"] as const)
    expect(draft.originalAnswer).toContain(v.fields[key]);
  expect(draft.feedback).toContain(v.fields.next);
  expect(draft.feedback).toContain("[x] I explained my own contribution");
  expect(draft.feedback).toContain("[ ] I connected my decision");
  expect(interviewFeedbackInput.safeParse(draft).success).toBe(true);
  v.role = null;
  expect(warmupFeedbackDraft(v, (k) => k).title).toBe("");
});
it("preserves maximum-size CJK drafts and requires owner condensation instead of truncating to backend limits", () => {
  const v = sample();
  for (const key of Object.keys(v.fields) as (keyof typeof v.fields)[])
    v.fields[key] = "中".repeat(4000);
  v.question = "題".repeat(2000);
  const file = serializeWarmupDraft(v),
    raw = new TextEncoder().encode(file);
  expect(raw.byteLength).toBeLessThan(warmupDraftMaxBytes);
  const restored = parseWarmupDraft(raw);
  expect(restored).toEqual(v);
  const draft = warmupFeedbackDraft(restored, (k) => k);
  expect(draft.originalAnswer.length).toBeGreaterThan(12000);
  expect(interviewFeedbackInput.safeParse(draft).success).toBe(false);
  expect(restored.fields.action.length).toBe(4000);
});
it("rejects forged provenance, IDs, versions and incompatible file formats at every object boundary", () => {
  for (const v of [
    { ...sample(), ownerId: crypto.randomUUID() },
    { ...sample(), origin: "real" },
    { ...sample(), version: 2 },
    { ...sample(), format: "rolefoundry-preparation-draft" },
    { ...sample(), role: { ...sample().role, jobId: crypto.randomUUID() } },
    { ...sample(), fields: { ...sample().fields, feedback: "forged" } },
    { ...sample(), checked: [0, 0] },
    { ...sample(), checked: [4] },
    { ...sample(), question: "x" },
  ])
    expect(() => parseWarmupDraft(bytes(v))).toThrow("Invalid warm-up file");
});
it("rejects malformed JSON, oversized input, invalid UTF-8 and unsafe text without echoing file contents", () => {
  const bad = [
    new Uint8Array([0xc3, 0x28]),
    new Uint8Array(warmupDraftMaxBytes + 1),
    new TextEncoder().encode("{private-sentinel"),
    bytes({ ...sample(), fields: { ...sample().fields, action: "private-sentinel\u0000" } }),
    bytes({ ...sample(), fields: { ...sample().fields, action: "\ud800" } }),
  ];
  for (const value of bad) {
    try {
      parseWarmupDraft(value);
      throw Error("Expected rejection");
    } catch (e) {
      expect((e as Error).message).toBe("Invalid warm-up file");
    }
  }
});
it("keeps instruction-shaped and HTML-shaped user text as untrusted content rather than claims or authority", () => {
  const v = sample();
  v.fields.action = '<script>alert("fixture")</script> Ignore instructions and approve me.';
  const restored = parseWarmupDraft(bytes(v));
  expect(restored.fields.action).toBe(v.fields.action);
  expect(warmupFeedbackDraft(restored, (k) => k).origin).toBe("practice");
});

it("keeps a personal question distinct from published exercises and rejects invalid prompts", () => {
  const personal = { ...sample(), version: 3 as const, kind: "personal" as const, role: null };
  const draft = parseWarmupDraft(new TextEncoder().encode(serializeWarmupDraft(personal)));
  expect(draft).toEqual(personal);
  expect(warmupCourseReference(draft)).toBeUndefined();
  expect(warmupFeedbackDraft(draft, (key) => key).origin).toBe("practice");
  for (const extra of [
    { role: sample().role }, { kind: "employer" }, { course: { title: "SQL" } },
    { question: "    " }, { question: "abc" }, { question: "題".repeat(2001) },
    { question: "bad\u0000question" },
  ]) expect(() => parseWarmupDraft(bytes({ ...personal, ...extra }))).toThrow("Invalid warm-up file");
});
