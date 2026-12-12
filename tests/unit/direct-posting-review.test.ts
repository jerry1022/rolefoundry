import { it, expect } from "vitest";
import { unlinkedDirectPostings } from "../../src/modules/jobs/direct-posting-review";
import type { PublishedJob } from "../../src/modules/jobs/model";

it("offers canonical employer links only for unlinked current non-demo sources on active jobs", () => {
  const now = Date.parse("2026-12-12T09:00:00Z");
  const source = {
    id: "direct",
    url: "https://boards.greenhouse.io/example/jobs/1234?ref=test#apply",
    isDemo: false,
    freshness: "current",
  };
  const job = {
    sources: [
      source,
      { ...source, id: "demo", isDemo: true },
      { ...source, id: "old", freshness: "uncertain" },
      { ...source, id: "linked", employerCheck: { status: "pending", checkedAt: null } },
      { ...source, id: "other", url: "https://jobs.example.invalid/open" },
    ],
  } as PublishedJob;
  const expired = { ...job, expiresAt: new Date(now).toISOString() };
  const invalid = { ...job, expiresAt: "unknown" };
  expect(unlinkedDirectPostings([job, expired, invalid], now)).toEqual([
    { job, source, href: "https://job-boards.greenhouse.io/example/jobs/1234" },
  ]);
});
