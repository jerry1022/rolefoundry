import { it, expect } from "vitest";
import type { PublishedJob } from "../../src/modules/jobs/model";
import { relatedRoles, relatedRoleQueries } from "../../src/modules/jobs/related-roles";

const now = Date.parse("2026-12-12T00:00:00Z");
function opening(id: string, required: string[], preferred: string[] = []) {
  return {
    id,
    revision: 1,
    specialization: "ai-llm-applications",
    publishedAt: "2026-11-30T00:00:00Z",
    sources: [
      {
        url: "https://example.org/" + id,
        isDemo: false,
        freshness: "current",
        lastValidatedAt: null,
      },
    ],
    requirements: [
      { priority: "preferred", text: "Optional", skills: preferred },
      { priority: "mandatory", text: "Required", skills: required },
    ],
  } as PublishedJob;
}
const base = opening("reference", ["python", "sql", "rag"], ["agents"]);

it("bounds discovery and never sends a job description or preferred-only skill to search", () => {
  expect(relatedRoleQueries(base)).toEqual([
    { q: "", specialization: base.specialization, sort: "newest", limit: 12 },
    { q: "", requiredSkill: "python", sort: "newest", limit: 12 },
    { q: "", requiredSkill: "sql", sort: "newest", limit: 12 },
  ]);
});

it("keeps exact mandatory indices, ranks recent checks first within shared skills and labels path fallbacks", () => {
  const fresh = opening("recent", ["rag", "agents"]);
  fresh.sources[0].lastValidatedAt = "2026-12-11T12:30:00Z";
  const broad = opening("same-path", ["agents"], ["python"]);
  const overlap = opening("overlap", ["sql", "python"]);
  const result = relatedRoles(base, [broad, overlap, fresh, overlap], now);
  expect(result.map((r) => r.job.id)).toEqual(["recent", "overlap", "same-path"]);
  expect(result[0].shared).toMatchObject([{ skill: "rag", index: 1 }]);
  expect(result[0].other.map((s) => s.skill)).toEqual(["agents"]);
  expect(result[2].shared).toEqual([]);
  expect(result[1].recent).toBe(false);
});

it("excludes unrelated, duplicate, expired, demonstration and disputed sources", () => {
  const demo = opening("demo", ["python"]);
  demo.sources[0].isDemo = true;
  const missing = opening("missing", ["python"]);
  missing.sources[0].employerCheck = { status: "not-listed", checkedAt: "2026-12-11T12:30:00Z" };
  const uncertain = opening("uncertain", ["python"]);
  uncertain.sources[0].freshness = "uncertain";
  const expired = opening("expired", ["python"]);
  expired.expiresAt = new Date(now).toISOString();
  const unrelated = opening("unrelated", ["agents"]);
  unrelated.specialization = "data-engineering";
  const valid = opening("a", ["python"]);
  const duplicate = { ...valid, id: "b" };
  expect(
    relatedRoles(
      base,
      [
        base,
        { ...base, id: "reference-copy" },
        demo,
        missing,
        uncertain,
        expired,
        unrelated,
        valid,
        duplicate,
      ],
      now,
    ).map((r) => r.job.id),
  ).toEqual(["a"]);
});
