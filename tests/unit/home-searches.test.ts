import { expect, it } from "vitest";
import { exampleOpening } from "../support/example-opening";
import { companyCandidate } from "../../src/modules/jobs/company-directory";
import {
  homeSearches,
  homeSearchCounts,
  homeSearchTime,
} from "../../src/modules/jobs/home-searches";
import { jobSearchQuery } from "../../src/modules/jobs/search-link";

const now = Date.parse("2026-12-09T00:00:00Z");
const date = "2026-12-02T00:00:00Z";
const role = companyCandidate(exampleOpening());
const source = { ...role.sources[0], lastValidatedAt: date };
const listed = { ...source, employerCheck: { status: "listed" as const, checkedAt: date } };

it("counts roles once across multiple links, preserves overlap and indicates partial coverage", () => {
  const data = [
    { ...role, salaryDisclosed: true, sources: [listed, listed] },
    {
      ...role,
      id: "other",
      workplace: "Hybrid" as const,
      salaryDisclosed: true,
      sources: [source],
    },
    { ...role, id: "remote", sources: [source] },
  ];
  const totals = homeSearchCounts({ data, partial: true }, now);
  expect(totals).toEqual({ asOf: now, partial: true, counts: { employer: 1, remote: 2, pay: 2 } });
  expect(JSON.stringify(totals)).not.toContain(role.title);
});

it("requires a recent real source and checks employer evidence on that exact link", () => {
  const stale = "2026-12-01T23:59:59Z";
  const future = "2026-12-09T00:00:01Z";
  const sources = [
    { ...listed, isDemo: true },
    { ...listed, freshness: "uncertain" as const },
    { ...listed, lastValidatedAt: stale },
    { ...listed, lastValidatedAt: future },
    { ...listed, employerCheck: { status: "not-listed" as const, checkedAt: date } },
    { ...listed, employerCheck: { status: "listed" as const, checkedAt: stale } },
  ];
  const data = [
    ...sources.map((s, i) => ({ ...role, id: String(i), sources: [s] })),
    { ...role, id: "expired", expiresAt: date, sources: [listed] },
    { ...role, id: "unpublished", publishedAt: future, sources: [listed] },
    { ...role, id: "one-recent", sources: [source, { ...listed, lastValidatedAt: stale }] },
  ];
  expect(homeSearchCounts({ data, partial: false }, now).counts).toEqual({
    employer: 0,
    remote: 1,
    pay: 0,
  });
});

it("opens reproducible newest-first searches with the same validation window", () => {
  const read = (href: string) => jobSearchQuery(new URL(href, "https://example.org").searchParams);
  const base = { sort: "newest", freshness: "recent-validation", q: "", limit: 20 };
  expect(read(homeSearches.employer)).toEqual({ ...base, freshness: "employer-confirmed" });
  expect(read(homeSearches.remote)).toEqual({ ...base, workplace: "Remote" });
  expect(read(homeSearches.pay)).toEqual({ ...base, salaryDisclosure: "stated" });
});

it("renders a consistent UTC timestamp across browsers and time zones", () => {
  expect(homeSearchTime(Date.parse("2026-12-19T04:03:20+08:00"))).toBe("2026-12-18 20:03 UTC");
});
