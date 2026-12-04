import { it, expect } from "vitest";
import {
  outcomesInPeriod,
  validOutcomePeriod,
  recentOutcomePeriod,
} from "../../src/modules/outcomes/review-period";
import { summarizeOutcomes, type OutcomeRow } from "../../src/modules/outcomes/analytics";
const row = (appliedAt: string | null): OutcomeRow => ({
  id: crypto.randomUUID(),
  title: "Synthetic",
  company: "Fixture",
  cycle: 1,
  appliedAt,
  interview: true,
  offer: false,
  resume: null,
  attribution: { expectedRevision: 0, channel: "unknown", reply: "unknown", resumeVersionId: null },
});
it("uses inclusive UTC days and actual offset instants, preserving missing-event exclusions", () => {
  const input = [
    row("2026-12-03T23:59:59.999Z"),
    row("2026-12-04T00:00:00Z"),
    row("2026-12-04T23:59:59.999Z"),
    row("2026-12-05T00:00:00Z"),
    row("2026-12-05T08:59:59+09:00"),
    row(null),
    row("invalid"),
  ];
  const review = outcomesInPeriod(input, { from: "2026-12-04", to: "2026-12-04" });
  expect(review.outsidePeriod).toBe(2);
  expect(review.invalidDates).toBe(1);
  expect(review.data).toEqual([input[1], input[2], input[4], input[5]]);
  expect(summarizeOutcomes(review.data).summary).toEqual({
    total: 3,
    interviews: 3,
    offers: 0,
    replies: 0,
    replyKnown: 0,
  });
  expect(summarizeOutcomes(review.data).excluded).toBe(1);
  expect(input).toHaveLength(7);
});
it("does not silently broaden invalid ranges, including invalid leap days or reversed bounds", () => {
  for (const range of [
    { from: "2026-02-29", to: "2026-03-01" },
    { from: "2026-12-05", to: "2026-12-04" },
    { from: "", to: "2026-12-04" },
    { from: "2026-2-04", to: "2026-12-04" },
    { from: "0000-01-01", to: "2026-12-04" },
  ]) {
    expect(validOutcomePeriod(range)).toBe(false);
    expect(() => outcomesInPeriod([], range)).toThrow("Invalid outcome review period");
  }
  expect(validOutcomePeriod({ from: "2028-02-29", to: "2028-02-29" })).toBe(true);
});
it("includes today in fixed calendar presets across leap months and year boundaries", () => {
  expect(recentOutcomePeriod(14, new Date("2027-01-03T23:59:59Z"))).toEqual({
    from: "2026-12-21",
    to: "2027-01-03",
  });
  expect(recentOutcomePeriod(30, new Date("2028-03-01T00:00:00Z"))).toEqual({
    from: "2028-02-01",
    to: "2028-03-01",
  });
});
it("restores all valid retained Applied cohorts without treating unrecorded events as rejection", () => {
  const input = [
    row("2020-01-01T00:00:00Z"),
    row("2030-01-01T00:00:00Z"),
    row(null),
    row("invalid"),
  ];
  const review = outcomesInPeriod(input, null);
  expect(review.outsidePeriod).toBe(0);
  expect(review.invalidDates).toBe(1);
  expect(summarizeOutcomes(review.data).summary.total).toBe(2);
  expect(summarizeOutcomes(review.data).excluded).toBe(1);
  expect(outcomesInPeriod([], null).data).toEqual([]);
});
