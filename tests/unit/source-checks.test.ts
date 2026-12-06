import { it, expect } from "vitest";
import { headlineEmployerCheck, latestSourceCheck } from "../../src/modules/jobs/source-checks";
it("chooses the latest actual instant rather than timestamp text order", () => {
  const sources = [
    { isDemo: false, lastValidatedAt: "2026-12-05T10:00:00+09:00" },
    { isDemo: false, lastValidatedAt: "2026-12-05T02:00:00Z" },
    { isDemo: false, lastValidatedAt: "2026-12-04T23:00:00Z" },
  ];
  const before = structuredClone(sources);
  expect(latestSourceCheck(sources)).toBe("2026-12-05T02:00:00Z");
  expect(sources).toEqual(before);
});
it("never borrows a newer successful date from a demonstration source", () => {
  expect(
    latestSourceCheck([
      { isDemo: true, lastValidatedAt: "2026-12-06T00:00:00Z" },
      { isDemo: false, lastValidatedAt: "2026-12-04T00:00:00Z" },
    ]),
  ).toBe("2026-12-04T00:00:00Z");
  expect(latestSourceCheck([{ isDemo: true, lastValidatedAt: "2026-12-06T00:00:00Z" }])).toBeNull();
});
it("keeps absent and invalid validation dates unknown", () => {
  expect(latestSourceCheck([])).toBeNull();
  expect(
    latestSourceCheck([
      { isDemo: false, lastValidatedAt: null },
      { isDemo: false, lastValidatedAt: "invalid date" },
    ]),
  ).toBeNull();
});

it("surfaces the latest dated employer listing only from current public sources", () => {
  const listed = (checkedAt: string | null) => ({ status: "listed" as const, checkedAt });
  const first = listed("2026-12-05T09:00:00+09:00");
  const latest = listed("2026-12-05T01:00:00Z");
  const sources = [
    { isDemo: false, freshness: "current" as const, employerCheck: first },
    { isDemo: false, freshness: "current" as const, employerCheck: latest },
    { isDemo: true, freshness: "current" as const, employerCheck: listed("2026-12-06T00:00:00Z") },
    {
      isDemo: false,
      freshness: "uncertain" as const,
      employerCheck: listed("2026-12-06T00:00:00Z"),
    },
    { isDemo: false, freshness: "current" as const, employerCheck: listed(null) },
  ];
  expect(headlineEmployerCheck(sources)).toEqual(latest);
  const warning = { status: "not-listed" as const, checkedAt: "2026-12-05T02:00:00Z" };
  expect(
    headlineEmployerCheck([
      ...sources,
      { isDemo: false, freshness: "uncertain", employerCheck: warning },
    ]),
  ).toEqual(warning);
});
