import { describe, it, expect } from "vitest";
import { questions, sessionQuestions } from "../../src/modules/interview/questions";
import { questionIds, sessionSchema, startSchema } from "../../src/modules/interview/model";
import { reportRequest } from "../../src/modules/interview/report";
import { coachingRequest } from "../../src/modules/interview/coaching";
const id = "00000000-0000-4000-8000-000000000001";
const base = sessionSchema.parse({
  id,
  locale: "en",
  level: "mid",
  weekly_hours: 2,
  revision: 1,
  state: "active",
  answers: { project: "I compared a fixed baseline using an evaluation set." },
  report: null,
  error_code: null,
  attempts: 0,
  retake_of: null,
  created_at: "2026-12-03",
  updated_at: "2026-12-03",
  lease_until: null,
});
describe("parallel interview practice", () => {
  it("covers the same five competencies with three different scenarios in every language", () => {
    for (const locale of ["en", "zh-TW", "ja"] as const) {
      const sets = ([0, 1, 2] as const).map((form) => questions(locale, form));
      for (const set of sets) {
        expect(set.map((q) => q.id)).toEqual([...questionIds]);
        expect(set.map((q) => q.skill)).toEqual(sets[0].map((q) => q.skill));
        expect(set.every((q) => q.prompt.length >= 12 && q.followup.length >= 8)).toBe(true);
      }
      questionIds.forEach((_, i) => {
        expect(new Set(sets.map((s) => s[i].prompt)).size).toBe(3);
        expect(new Set(sets.map((s) => s[i].followup)).size).toBe(3);
      });
    }
  });
  it("preserves legacy sessions and validates explicit retake requests", () => {
    expect(base.question_form).toBe(0);
    expect(sessionQuestions(base)).toEqual(questions("en"));
    expect(startSchema.parse({ locale: "en", level: "mid", weeklyHours: 2 }).retakeMode).toBe(
      "same",
    );
    expect(
      startSchema.safeParse({ locale: "en", level: "mid", weeklyHours: 2, retakeMode: "alternate" })
        .success,
    ).toBe(false);
    expect(
      startSchema.safeParse({
        locale: "en",
        level: "mid",
        weeklyHours: 2,
        retakeOf: id,
        retakeMode: "alternate",
      }).success,
    ).toBe(true);
    expect(
      startSchema.safeParse({ locale: "en", level: "mid", weeklyHours: 2, question_form: 2 })
        .success,
    ).toBe(false);
  });
  it("uses frozen questions in coaching and reports, with exact custom follow-up precedence", () => {
    const frozen = questions("en", 1).map((q) => ({ ...q, prompt: `Archived: ${q.prompt}` }));
    const session = {
      ...base,
      question_form: 1,
      question_set: frozen,
      answers: { ...base.answers, "project-followup": "I used a fixed baseline." },
    };
    expect(sessionQuestions(session)[0].prompt).toBe(frozen[0].prompt);
    expect(
      coachingRequest(
        session,
        { kind: "followup", question: "project", expectedRevision: 1 },
        id,
        id,
      ).segments.find((s) => s.label === "question")?.text,
    ).toBe(frozen[0].prompt);
    const request = reportRequest(session, id, id);
    expect(request.segments.find((s) => s.ref === "project-followup-question")?.text).toBe(
      frozen[0].followup,
    );
    const custom = {
      ...session,
      custom_questions: {
        project: { prompt: "Actual role-specific prompt", quote: "role text", hint: "hint" },
      },
      coaching: {
        project: { prompt: "Actual answer-specific follow-up", quote: "baseline", hint: "hint" },
      },
    };
    const actual = reportRequest(custom, id, id);
    expect(actual.segments.find((s) => s.ref === "project-question")?.text).toBe(
      "Actual role-specific prompt",
    );
    expect(actual.segments.find((s) => s.ref === "project-followup-question")?.text).toBe(
      "Actual answer-specific follow-up",
    );
  });
  it("rejects an incomplete or duplicate question snapshot", () => {
    expect(
      sessionSchema.safeParse({ ...base, question_set: questions("en").slice(0, 4) }).success,
    ).toBe(false);
    expect(
      sessionSchema.safeParse({ ...base, question_set: Array(5).fill(questions("en")[0]) }).success,
    ).toBe(false);
  });
});
