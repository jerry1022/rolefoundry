import { it, expect } from "vitest";
import { searchSkills } from "../../src/modules/jobs/search-skills";
import { comparisonJob, sharedRequiredSkills } from "../../src/modules/jobs/comparison";
import type { PublishedJob } from "../../src/modules/jobs/model";

function role(id: string, skills: string[]) {
  return {
    id,
    requirements: [
      { priority: "preferred", skills: ["agents"] },
      { priority: "mandatory", skills },
      { priority: "mandatory", skills: skills.slice(0, 1) },
    ],
    sources: [{ isDemo: false, freshness: "current" }],
  } as PublishedJob;
}

it("counts distinct public roles per mandatory skill, keeps the first exact excerpt and limits comparison size", () => {
  const a = role("a", ["python", "sql"]);
  const expired = { ...role("expired", ["rag"]), expiresAt: "2024-01-01T00:00:00Z" };
  const demo = role("demo", ["python"]);
  demo.sources[0].isDemo = true;
  const missing = role("missing", ["python"]);
  missing.sources[0].employerCheck = { status: "not-listed", checkedAt: null };
  const { rows, total } = searchSkills(
    [
      a,
      a,
      expired,
      demo,
      missing,
      role("b", ["python"]),
      role("c", ["python"]),
      role("d", ["python"]),
      role("untagged", []),
    ],
    Date.parse("2026-12-12T00:00:00Z"),
  );
  expect(total).toBe(5);
  expect(rows.map((row) => [row.skill, row.count])).toEqual([
    ["python", 4],
    ["sql", 1],
  ]);
  expect(rows[0].examples.map(({ job, index }) => [job.id, index])).toEqual([
    ["a", 1],
    ["b", 1],
    ["c", 1],
  ]);
});
it("brings a selected shared requirement into view and ignores preferred-only or unrelated focus values", () => {
  const entries = ["a", "b"].map((id) => ({
    id,
    state: "available" as const,
    job: comparisonJob(role(id, ["python", "sql", "rag", "evaluation"])),
  }));
  expect(sharedRequiredSkills(entries, "evaluation").skills[0].skill).toBe("evaluation");
  for (const focus of ["agents", "unknown"])
    expect(sharedRequiredSkills(entries, focus).skills.map((row) => row.skill)).toEqual([
      "python",
      "sql",
      "rag",
    ]);
});

it("separates project matches in mandatory text from counted skill tags", async () => {
  const { searchProjects } = await import("../../src/modules/learning/search-projects");
  const a = role("a", []);
  a.requirements[0].text = "Use Python for scripting";
  a.requirements[1].text = "Evaluate AI agents with Pydantic";
  a.requirements[2].text = "Evaluate AI agents again";
  const demo = { ...a, id: "demo", sources: [{ ...a.sources[0], isDemo: true }] };
  const missing = {
    ...a,
    id: "missing",
    sources: [
      { ...a.sources[0], employerCheck: { status: "not-listed" as const, checkedAt: null } },
    ],
  };
  const result = searchSkills([demo, missing, a, a], Date.now());
  expect(result.rows).toEqual([]);
  expect(
    searchProjects(result.eligible).map((group) => [
      group.id,
      group.examples.map((e) => [e.job.id, e.index]),
    ]),
  ).toEqual([
    ["agent-evaluation", [["a", 1]]],
    ["validate-llm-output", [["a", 1]]],
  ]);
});
