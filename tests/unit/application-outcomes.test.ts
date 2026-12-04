import { it, expect } from "vitest";
import { summarizeOutcomes, type OutcomeRow } from "../../src/modules/outcomes/analytics";
const row = (data: Partial<OutcomeRow> = {}): OutcomeRow => ({
  id: crypto.randomUUID(),
  title: "Synthetic",
  company: "Fixture",
  cycle: 1,
  appliedAt: "2026-12-04",
  interview: false,
  offer: false,
  attribution: { expectedRevision: 0, channel: "unknown", reply: "unknown", resumeVersionId: null },
  resume: null,
  ...data,
});
it("uses actual Applied cohorts and keeps unknown replies out of reply denominators", () => {
  const result = summarizeOutcomes([
    row(),
    row({ appliedAt: null, interview: true }),
    row({
      interview: true,
      attribution: {
        expectedRevision: 1,
        channel: "referral",
        reply: "received",
        resumeVersionId: null,
      },
    }),
  ]);
  expect(result.summary).toEqual({ total: 2, replies: 1, replyKnown: 1, interviews: 1, offers: 0 });
  expect(result.excluded).toBe(1);
  expect(result.channels.find((c) => c.channel === "referral")?.total).toBe(1);
  expect(result.resumes[0].id).toBeNull();
});
it("does not infer an interview from an offer or a submitted version from another resume", () => {
  const id = crypto.randomUUID();
  const r = row({ offer: true, resume: { id, version: 2, filename: "Authored" } });
  const result = summarizeOutcomes([r]);
  expect(result.summary.interviews).toBe(0);
  expect(result.summary.offers).toBe(1);
  expect(result.resumes[0].id).toBe(id);
  expect(summarizeOutcomes([]).summary.total).toBe(0);
});
