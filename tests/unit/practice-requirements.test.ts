import { expect, it } from "vitest";
import { exampleOpening } from "../support/example-opening";
import { practiceRequirements } from "../../src/modules/learning/practice-requirements";
import { practiceSources } from "../../src/modules/learning/role-practice";
import { publicRoleRequirementHref } from "../../src/modules/jobs/requirement-focus";
const now = Date.parse("2026-12-13T10:00:00Z");
const sample = exampleOpening();
const source = sample.sources[0];
function requirement(text: string, priority: "mandatory" | "preferred" = "mandatory") {
  return { ...sample.requirements[0], text, priority };
}
function withText(text: string) {
  return exampleOpening({ requirements: [requirement(text)] });
}
it.each([
  ["late-events", "Monitor data pipelines."],
  ["reconcile", "撰寫SQL查詢"],
  ["throughput", "deployment latency"],
  ["review-queue", "Model-evaluation skills"],
  ["support", "AI agents"],
  ["conflict", "RAG/LLM"],
  ["undo", "ユーザビリティ調査"],
  ["formats", "Video editing"],
  ["voice", "A/B testing"],
] as const)("links %s to an exact requirement span", (id, text) => {
  const row = practiceRequirements([withText(text)], id, now)[0];
  expect(row.term.length).toBeGreaterThan(0);
  expect(text.slice(row.start, row.start + row.term.length)).toEqual(row.term);
});
it("preserves publication and requirement identities and ranks mandatory requirements before preferences", () => {
  const first = exampleOpening({ requirements: [requirement("SQL", "preferred")] });
  const second = exampleOpening({
    requirements: [
      requirement("SQL", "preferred"),
      requirement("Build dashboards"),
      requirement("Advanced SQL"),
    ],
  });
  const matches = practiceRequirements([first, second], "reconcile", now);
  expect(matches.map((m) => m.job.id)).toEqual([second.id, first.id]);
  expect(matches[0].index).toBe(2);
  expect(publicRoleRequirementHref(matches[0].job, matches[0].index)).toBe(
    "/roles/" + second.id + "/#requirement-" + second.versionId + "-2",
  );
});
it("does not infer requirements from loose substrings, titles, responsibilities or dictionary labels", () => {
  const role = exampleOpening({
    title: "SQL analyst",
    responsibilities: ["RAG and AI agents"],
    requirements: [requirement("PostgreSQL storage, UXResearch and Linux")],
  });
  for (const { id } of practiceSources) expect(practiceRequirements([role], id, now)).toEqual([]);
});
it("handles literal punctuation in a custom term and restores the default for blank input", () => {
  const job = withText("C++ and model evaluation");
  for (const term of ["C++", "model   evaluation", " "])
    expect(practiceRequirements([job], "review-queue", now, term)).toHaveLength(1);
  for (const term of [".*", "(C++", "[a-z]", "SQL"])
    expect(practiceRequirements([job], "review-queue", now, term)).toEqual([]);
});
it("excludes demos, expired roles, uncertain sources and withdrawn listings even with another current source", () => {
  const job = withText("SQL");
  const rows = [
    { ...job, expiresAt: new Date(now).toISOString() },
    { ...job, sources: [source, { ...source, isDemo: true }] },
    { ...job, sources: [{ ...source, freshness: "uncertain" as const }] },
    {
      ...job,
      sources: [
        source,
        {
          ...source,
          employerCheck: { status: "not-listed" as const, checkedAt: new Date(now).toISOString() },
        },
      ],
    },
  ];
  expect(practiceRequirements(rows, "reconcile", now)).toEqual([]);
});
it("never reports future checks or dates from uncertain sources", () => {
  const current = { ...source, lastValidatedAt: "2026-12-10T09:25:00Z" };
  const job = {
    ...withText("SQL"),
    sources: [
      current,
      { ...source, lastValidatedAt: "2027-03-01T12:00:00Z" },
      { ...source, freshness: "uncertain" as const, lastValidatedAt: "2026-12-11T12:00:00Z" },
    ],
  };
  expect(practiceRequirements([job], "reconcile", now)[0].checked).toEqual(current.lastValidatedAt);
});
