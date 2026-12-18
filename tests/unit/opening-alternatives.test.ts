import { it, expect } from "vitest";
import type { CompanyCandidate } from "../../src/modules/jobs/company-snapshot";
import type { PublishedJob } from "../../src/modules/jobs/model";
import { openingAlternatives } from "../../src/modules/jobs/opening-alternatives";
import { shareLocationName } from "../../src/modules/jobs/location";

const now = Date.parse("2026-12-12T00:00:00Z");
const checked = "2026-12-11T00:00:00Z";
const source = {
  id: "original",
  versionId: "previous",
  location: "Taipei - Neihu",
  workplace: "Hybrid",
  specialization: "machine-learning",
  sources: [{ url: "https://jobs.test/original" }],
  requirements: [
    { priority: "mandatory", skills: ["python"] },
    { priority: "preferred", skills: ["sql"] },
  ],
} as PublishedJob;

function candidate(id: string): CompanyCandidate {
  return {
    id,
    versionId: id + "-v",
    title: "AI engineer",
    company: "Example",
    location: "London",
    specialization: "machine-learning",
    salaryDisclosed: false,
    workplace: "Hybrid",
    publishedAt: checked,
    expiresAt: null,
    sources: [
      {
        id,
        isDemo: false,
        url: "https://jobs.test/" + id,
        freshness: "current",
        lastValidatedAt: checked,
      },
    ],
    required: [
      { skill: "sql", index: 0 },
      { skill: "python", index: 2 },
    ],
  };
}

it("prioritizes shared mandatory skills and explicit location aliases, never inferring eligibility", () => {
  const nearby = { ...candidate("a"), location: "台北, 台灣" };
  const fallback = {
    ...candidate("b"),
    location: "Taipei",
    required: [{ skill: "sql", index: 1 }],
  };
  const listed = candidate("c");
  listed.sources[0].employerCheck = { status: "listed", checkedAt: checked };
  const rows = openingAlternatives(source, [fallback, listed, nearby], now);
  expect(rows.map((r) => r.id)).toEqual(["a", "c", "b"]);
  expect(rows[0].focus).toEqual({ skill: "python", index: 2 });
  expect(rows[0]).not.toHaveProperty("sources");
  expect(rows[1].employer).toBe(true);
  expect(rows[2].focus).toBeNull();
  expect(shareLocationName("US Only", "United States - California")).toBe(true);
  expect(shareLocationName("US Only", "Australia")).toBe(false);
  expect(shareLocationName("Taipei", "Taiwan")).toBe(false);
});

it("excludes duplicates, expired, unrelated, demo, stale, future and conflicting listings", () => {
  const negative = candidate("negative");
  negative.sources.push({
    ...negative.sources[0],
    employerCheck: { status: "not-listed", checkedAt: checked },
  });
  const batch = ["demo", "stale", "future", "uncertain", "copy"].map(candidate);
  batch[0].sources[0].isDemo = true;
  batch[1].sources[0].lastValidatedAt = "2026-12-04T23:59:59Z";
  batch[2].sources[0].lastValidatedAt = "2026-12-13T00:00:00Z";
  batch[3].sources[0].freshness = "uncertain";
  batch[4].sources[0].url = source.sources[0].url + "/#apply";
  const one = candidate("one");
  const options = openingAlternatives(
    source,
    [
      ...batch,
      negative,
      candidate(source.id),
      { ...candidate("expired"), expiresAt: checked },
      { ...candidate("other"), specialization: "ai-research", required: [] },
      one,
      { ...one, id: "two" },
      one,
    ],
    now,
  );
  expect(options.map((row) => row.id)).toEqual(["one"]);
  expect(
    openingAlternatives(source, ["d", "g", "b", "j", "a"].map(candidate), now).map((r) => r.id),
  ).toEqual(["a", "b", "d"]);
});
