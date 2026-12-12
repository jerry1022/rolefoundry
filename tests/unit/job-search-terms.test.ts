import { describe, expect, it, vi } from "vitest";
import { querySchema, type PublishedJob } from "../../src/modules/jobs/model";
import type { CatalogClient } from "../../src/modules/jobs/ports";
import { suggestJobSearch } from "../../src/modules/jobs/search-recovery";
import { searchTermsAsFilters } from "../../src/modules/jobs/search-terms";

describe("keyword search with place, mode and internship terms", () => {
  it.each([
    ["東京 機械学習", { location: "Tokyo", q: "machine learning" }],
    ["日本 インターン", { location: "Japan", q: "", level: "Intern" }],
    ["台北 實習生 Python", { location: "Taipei", q: "python", level: "Intern" }],
    ["Hong Kong 遠端 Python", { location: "Hong Kong", workplace: "Remote", q: "python" }],
    ["ＲＡＧ　リモート", { workplace: "Remote", q: "rag" }],
    [
      "on-site United States of America Software",
      { location: "United States", workplace: "On-site", q: "software" },
    ],
    ["new role Seoul", { location: "Seoul", q: "new role" }],
  ] as const)("recognizes complete terms in %s", (q, expected) => {
    expect(searchTermsAsFilters(querySchema.parse({ q }))).toMatchObject(expected);
  });

  it.each([
    { q: "Remote AI", workplace: "Hybrid" },
    { q: "東京 python", location: "台北" },
    { q: "intern", level: "Mid" },
    { q: "Singapore Tokyo" },
    { q: "on-site remote" },
    { q: "東京大学" },
    { q: "join us" },
    { q: "remote-first infrastructure" },
    { q: "internationalization" },
  ])("keeps ambiguous or conflicting terms intact for $q", (input) => {
    expect(searchTermsAsFilters(querySchema.parse(input))).toBeUndefined();
  });

  it("keeps disclosures and skill filters while skipping negative observations from either source", async () => {
    const query = querySchema.parse({
      q: "遠端 資料工程",
      requiredSkill: "python",
      location: "台北",
      level: "Mid",
      sort: "newest",
      salaryDisclosure: "stated",
      workAuthorizationDisclosure: "stated",
      cursor: "old",
    });
    const source = { isDemo: false, freshness: "current" };
    const items = [
      { versionId: "missing", sources: [source] },
      {
        versionId: "conflict",
        sources: [source, { ...source, employerCheck: { status: "not-listed" } }],
      },
      { versionId: "ok", sources: [source] },
    ] as PublishedJob[];
    const list = vi.fn<CatalogClient["list"]>().mockResolvedValue({
      data: items,
      nextCursor: null,
      revision: 1,
      recipe: "lexical-v1",
      appliedFilters: {},
      counts: {},
    });
    const adjusted = { ...query, workplace: "Remote", q: "data engineering", cursor: undefined };
    const suggestion = await suggestJobSearch(
      { list },
      query,
      new AbortController().signal,
      new Set(["missing"]),
    );
    expect(suggestion).toEqual({ kind: "structured", query: adjusted, jobs: [items[2]] });
    expect(list).toHaveBeenCalledExactlyOnceWith(
      { ...adjusted, limit: 6 },
      expect.any(AbortSignal),
    );
  });

  it("avoids narrower searches after an empty unfiltered catalog", async () => {
    const list = vi.fn<CatalogClient["list"]>();
    expect(
      await suggestJobSearch(
        { list },
        querySchema.parse({ sort: "newest" }),
        new AbortController().signal,
      ),
    ).toBeNull();
    expect(list).not.toHaveBeenCalled();
  });
});
