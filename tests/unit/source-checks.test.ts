import { it, expect } from "vitest";
import { latestSourceCheck } from "../../src/modules/jobs/source-checks";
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
