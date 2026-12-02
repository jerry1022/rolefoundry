import { describe, expect, it } from "vitest";
import { interviewSpec, reportRequest, buildReport } from "../../src/modules/interview/report";
import { nextPracticeActions } from "../../src/modules/interview/next-actions";
import { sessionSchema } from "../../src/modules/interview/model";
const session = sessionSchema.parse({
  id: "00000000-0000-4000-8000-000000000001",
  locale: "ja",
  level: "mid",
  weekly_hours: 1,
  revision: 1,
  state: "sealed",
  answers: { project: "I compared the baseline against a held out evaluation set." },
  report: null,
  error_code: null,
  attempts: 0,
  retake_of: null,
  created_at: "2026-12-01",
  updated_at: "2026-12-01",
  lease_until: null,
});
const request = reportRequest(
  session,
  "00000000-0000-4000-8000-000000000002",
  "00000000-0000-4000-8000-000000000003",
);
const review = {
  answerRef: "project",
  quote: "compared the baseline",
  strength: "A baseline is explicit.",
  improvement: "Explain the metric.",
  practice: "Define a metric and compare ten examples.",
};
describe("interview evidence and plan boundaries", () => {
  it("rejects fabricated quotes and duplicate answer judgments", () => {
    expect(interviewSpec.verify!({ reviews: [review] }, request)).toBe(true);
    expect(
      interviewSpec.verify!(
        { reviews: [{ ...review, quote: "Invented personal achievement" }] },
        request,
      ),
    ).toBe(false);
    expect(interviewSpec.verify!({ reviews: [review, review] }, request)).toBe(false);
  });
  it("requires practice to accompany an improvement", () => {
    expect(interviewSpec.verify!({ reviews: [{ ...review, practice: null }] }, request)).toBe(
      false,
    );
  });
  it("marks very short answers as insufficient instead of requiring impossible quotes", () => {
    const value = reportRequest(
      { ...session, answers: { project: session.answers.project, retrieval: "ok" } },
      request.ownerId,
      request.taskId,
    );
    expect(value.allowedRefs).toEqual(["project"]);
  });
  it("minimizes contacts and preserves the requested interview language", () => {
    const value = reportRequest(
      { ...session, answers: { project: "Contact me at private@example.com for the details." } },
      request.ownerId,
      request.taskId,
    );
    expect(value.locale).toBe("ja");
    expect(JSON.stringify(value)).not.toContain("private@example.com");
  });
  it("treats the role as context rather than answer evidence", () => {
    const value = reportRequest(
      { ...session, role_context: "RAG engineer contact hiring@example.com" },
      request.ownerId,
      request.taskId,
    );
    expect(value.segments.find((segment) => segment.label === "job context")?.text).not.toContain(
      "hiring@example.com",
    );
    expect(value.allowedRefs).not.toContain("target-role");
    expect(
      interviewSpec.verify!({ reviews: [{ ...review, answerRef: "target-role" }] }, value),
    ).toBe(false);
  });
  it("shows only three due actions and defers future spaced reviews", () => {
    const report = buildReport(
      session,
      { reviews: [review] },
      [],
      "lunaroute",
      "test",
      "2026-12-01T00:00:00Z",
    );
    const completed = {
      ...session,
      state: "completed" as const,
      report,
      practice: {
        "0": { reviews: 1, reviewedAt: "2026-12-01", nextDue: "2026-12-02", evidenceUrl: "" },
      },
    };
    expect(nextPracticeActions([completed], Date.parse("2026-12-01T12:00:00Z"))).toEqual([]);
    expect(nextPracticeActions([completed], Date.parse("2026-12-03"))).toHaveLength(1);
    const active = Array.from({ length: 5 }, (_, index) => ({
      ...session,
      id: String(index),
      state: "active" as const,
    }));
    expect(nextPracticeActions(active, Date.now())).toHaveLength(3);
  });
  it("keeps practice within each week's budget without inventing courses", () => {
    const report = buildReport(
      session,
      { reviews: [review] },
      [],
      "lunaroute",
      "test-model",
      "2026-12-01",
    );
    expect(report.courses).toEqual([]);
    for (const week of [1, 2])
      expect(
        report.plan.filter((p) => p.week === week).reduce((n, p) => n + p.minutes, 0),
      ).toBeLessThanOrEqual(60);
    expect(report.plan.every((p) => p.courseId === null)).toBe(true);
  });
});
