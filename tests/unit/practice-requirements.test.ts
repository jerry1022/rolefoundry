import { expect, it } from "vitest";
import { exampleOpening } from "../support/example-opening";
import { appendCatalogPage, type CatalogSample } from "../../src/modules/jobs/catalog-sample";
import {
  practiceOpenings,
  descriptionScenarios,
  practiceSuggestions,
  practiceRequirements,
} from "../../src/modules/learning/practice-requirements";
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

it("shows distinct employers within each priority and skips future openings", () => {
  const rows = ["Ａ", "a", "B", "A", "C", "C"].map((company, index) =>
    exampleOpening({
      company,
      requirements: [requirement("SQL", index >= 3 ? "preferred" : "mandatory")],
    }),
  );
  const future = exampleOpening({
    company: "D",
    publishedAt: "2028-01-01T00:00:00Z",
    requirements: [requirement("SQL")],
  });
  expect(practiceRequirements([future, ...rows], "reconcile", now).map((m) => m.job.id)).toEqual(
    [0, 2, 1, 3, 4, 5].map((i) => rows[i].id),
  );
});
it("rejects a catalog batch beyond the requested limit", () => {
  const data = Array.from({ length: 51 }, () => withText("SQL"));
  expect(appendCatalogPage(undefined, { data, revision: 1, nextCursor: null }, now)).toBeNull();
});

it("deduplicates page boundaries but rejects mixed snapshots, repeated cursors and version changes", () => {
  const a = withText("SQL"),
    b = withText("UX");
  const first = appendCatalogPage(
    undefined,
    { data: [a, a], revision: 1, nextCursor: "second" },
    now,
  )!;
  const page = { data: [a, b], revision: 1, nextCursor: "third" };
  const second = appendCatalogPage(first, page, now + 1)!;
  expect(second.jobs).toEqual([a, b]);
  expect(first.jobs).toEqual([a]);
  expect(second.asOf).toBe(now + 1);
  expect(appendCatalogPage(second, { ...page, nextCursor: "second" }, now + 2)).toBeNull();
  expect(appendCatalogPage(first, { ...page, revision: 2 }, now + 2)).toBeNull();
  expect(
    appendCatalogPage(first, { ...page, data: [{ ...a, versionId: b.versionId }] }, now + 2),
  ).toBeNull();
  const done = appendCatalogPage(second, { ...page, nextCursor: null }, now + 2)!;
  expect(done.limited).toBe(false);
  expect(appendCatalogPage(done, page, now + 3)).toBeNull();
});
it("limits the sample to six requested batches and signals truncation only if there is another page", () => {
  let cache: CatalogSample | undefined;
  for (let i = 0; i < 5; i++) {
    cache = appendCatalogPage(
      cache,
      {
        revision: 2,
        data: Array.from({ length: 50 }, () => withText("SQL")),
        nextCursor: String(i),
      },
      now,
    )!;
  }
  const end = Array.from({ length: 50 }, () => withText("UX"));
  const limited = appendCatalogPage(cache, { revision: 2, data: end, nextCursor: "six" }, now)!;
  expect(limited.jobs).toHaveLength(300);
  expect(limited.nextCursor).toBeNull();
  expect(limited.limited).toBe(true);
  expect(appendCatalogPage(cache, { revision: 2, data: end, nextCursor: null }, now)?.limited).toBe(
    false,
  );
});

const recent = { ...source, lastValidatedAt: new Date(now).toISOString() };
const overlap = exampleOpening({
  requirements: [
    requirement("Monitor SQL data pipelines"),
    requirement("Implement data processing"),
  ],
  sources: [recent],
});
const pair = ["late-events", "reconcile"] as const;

it("reassigns a broad line to show distinct evidence for each practiced topic", () => {
  const [match] = practiceOpenings([overlap], pair, now);
  expect(match.examples).toEqual([
    { topic: "reconcile", term: "SQL", index: 0, start: 8 },
    { topic: "late-events", term: "data processing", index: 1, start: 10 },
  ]);
  expect(match.mandatory).toBe(2);
  expect(practiceOpenings([overlap], ["late-events", "late-events"], now)).toEqual([]);
  const same = requirement("monitor   sql data pipelines");
  expect(
    practiceOpenings([{ ...overlap, requirements: [overlap.requirements[0], same] }], pair, now),
  ).toEqual([]);
});

it("sorts roles by distinct topics then mandatory matches without counting preferences as required", () => {
  const mixed = exampleOpening({
    sources: [recent],
    requirements: [requirement("SQL"), requirement("Build data pipelines", "preferred")],
  });
  const triple = exampleOpening({
    sources: [recent],
    requirements: [...mixed.requirements, requirement("Monitor latency", "preferred")],
  });
  const roles = practiceOpenings([mixed, overlap, triple], [...pair, "throughput"], now);
  expect(roles.map(({ job, mandatory }) => [job.id, mandatory])).toEqual([
    [triple.id, 1],
    [overlap.id, 2],
    [mixed.id, 1],
  ]);
});

it("excludes expired, stale, unverified, withdrawn and demo roles from cross-topic practice", () => {
  const jobs = [
    { ...overlap, expiresAt: new Date(now).toISOString() },
    { ...overlap, sources: [source] },
    {
      ...overlap,
      sources: [{ ...recent, lastValidatedAt: new Date(now - 7 * 86400000 - 1).toISOString() }],
    },
    { ...overlap, sources: [{ ...recent, lastValidatedAt: new Date(now + 1).toISOString() }] },
    { ...overlap, sources: [recent, { ...source, isDemo: true }] },
    {
      ...overlap,
      sources: [
        recent,
        {
          ...source,
          employerCheck: { status: "not-listed" as const, checkedAt: recent.lastValidatedAt },
        },
      ],
    },
  ];
  expect(practiceOpenings(jobs, pair, now)).toEqual([]);
});

it("suggests only an untried topic from a separate requirement on the same recent job", () => {
  const job = exampleOpening({
    sources: [recent],
    requirements: [requirement("UX research"), requirement("Build AI agents")],
  });
  const partial = exampleOpening({ sources: [recent], requirements: [requirement("UX research")] });
  const other = exampleOpening({ sources: [recent], requirements: [requirement("AI agents")] });
  const rows = practiceSuggestions([partial, other, job], ["undo", "formats"], now);
  expect(rows.map((row) => row.job.id)).toEqual([job.id, partial.id]);
  expect(rows[0].examples).toEqual([{ topic: "undo", term: "UX", index: 0, start: 0 }]);
  expect(rows[0].suggestion).toEqual({ topic: "support", term: "AI agents", index: 1, start: 6 });
  expect(rows[1].suggestion).toBeUndefined();
  expect(practiceSuggestions([job], ["undo", "support"], now)[0].suggestion).toBeUndefined();
  expect(practiceSuggestions([job], [], now)).toEqual([]);
  expect(practiceSuggestions([job], ["voice"], now)).toEqual([]);
  expect(practiceSuggestions([job], ["undo"], now + 7 * 86400000 + 1)).toEqual([]);
  expect(
    practiceSuggestions([{ ...job, expiresAt: new Date(now).toISOString() }], ["undo"], now),
  ).toEqual([]);
});
it("does not suggest a second topic from duplicates or the same requirement", () => {
  const job = exampleOpening({
    sources: [recent],
    requirements: [requirement("Data pipelines and SQL"), requirement("DATA  PIPELINES AND SQL")],
  });
  const [match] = practiceSuggestions([job], ["late-events"], now);
  expect(match.suggestion).toBeUndefined();
});

it("selects one practice question per topic by required status and original position", () => {
  const items = [
    requirement("SQL dashboards", "preferred"),
    requirement("熟悉 RAG 與資料管線"),
    requirement("🧪 使用SQL處理資料"),
    requirement("動画生成およびAIエージェントの経験", "preferred"),
    { text: "Also model evaluation", priority: null },
  ];
  const matches = descriptionScenarios(items);
  expect(matches.map((m) => [m.topic, m.index])).toEqual([
    ["conflict", 1],
    ["late-events", 1],
    ["reconcile", 2],
    ["formats", 3],
    ["support", 3],
    ["review-queue", 4],
  ]);
  for (const { start, index, term } of matches)
    expect(items[index].text.slice(start, start + term.length)).toBe(term);
  expect(descriptionScenarios([requirement("NoSQL storage, fragrance, UXO")])).toEqual([]);
  expect(descriptionScenarios([])).toEqual([]);
});
