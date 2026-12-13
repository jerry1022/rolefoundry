import { expect, it, vi } from "vitest";
import { querySchema, type PublishedJob } from "../../src/modules/jobs/model";
import type { CatalogClient } from "../../src/modules/jobs/ports";
import { suggestJobSearch } from "../../src/modules/jobs/search-recovery";

const page = (data: PublishedJob[] = []) => ({
  data,
  nextCursor: null,
  revision: 1,
  recipe: "lexical-v1" as const,
  appliedFilters: {},
  counts: {},
});
const signal = new AbortController().signal;
const checkedAt = new Date(Date.now() - 60_000).toISOString();
const preview = (sourceFields = {}) =>
  ({
    expiresAt: null,
    sources: [{ isDemo: false, freshness: "current", lastValidatedAt: checkedAt, ...sourceFields }],
  }) as PublishedJob;

it("offers source-verified matches by changing only employer confirmation", async () => {
  const query = querySchema.parse({
    q: "evaluation engineer",
    location: "Taipei",
    workplace: "Remote",
    level: "Mid",
    requiredSkill: "evaluation",
    sort: "newest",
    freshness: "employer-confirmed",
    salaryDisclosure: "stated",
    workAuthorizationDisclosure: "stated",
    cursor: "old-page",
  });
  const eligible = preview();
  const list = vi
    .fn<CatalogClient["list"]>()
    .mockResolvedValue(
      page([
        preview({ isDemo: true }),
        preview({ employerCheck: { status: "not-listed", checkedAt } }),
        eligible,
      ]),
    );
  const adjusted = { ...query, freshness: "recent-validation", cursor: undefined, limit: 6 };
  expect(await suggestJobSearch({ list }, query, signal)).toEqual({
    kind: "source-verified",
    query: adjusted,
    jobs: [eligible],
  });
  expect(list).toHaveBeenCalledTimes(1);
  expect(list).toHaveBeenCalledWith(adjusted, expect.any(AbortSignal));
});

it("suggests a different required skill backed by current roles under the same region and filters", async () => {
  const query = querySchema.parse({
    requiredSkill: "evaluation",
    location: "Tokyo",
    workplace: "Hybrid",
    q: "engineer",
    salaryDisclosure: "stated",
    cursor: "old-page",
  });
  const role = (fields: object, requirements: PublishedJob["requirements"]) => ({
    ...preview(fields),
    requirements,
  });
  const needs = (skill: string, priority: "mandatory" | "preferred" = "mandatory") => ({
    text: skill,
    skills: [skill],
    sourceSkills: [skill],
    skillLabels: { [skill]: skill },
    priority,
  });
  const first = role({}, [needs("python"), needs("python"), needs("rag", "preferred")]);
  const second = role({}, [needs("python"), needs("rag")]);
  const ignored = role({ isDemo: true }, [needs("a-demo-skill")]);
  const closed = role({ employerCheck: { status: "not-listed" } }, [needs("an-older-skill")]);
  const list = vi
    .fn<CatalogClient["list"]>()
    .mockResolvedValueOnce(page())
    .mockResolvedValueOnce(page([first, second, ignored, closed]));
  const suggestion = await suggestJobSearch({ list }, query, signal);
  expect(list.mock.calls.map(([value]) => value)).toEqual([
    {
      ...query,
      requiredSkill: undefined,
      preferredSkill: "evaluation",
      cursor: undefined,
      limit: 6,
    },
    { ...query, requiredSkill: undefined, cursor: undefined, limit: 20 },
  ]);
  expect(suggestion).toEqual({
    kind: "other-required-skill",
    skill: "python",
    query: { ...query, requiredSkill: "python", cursor: undefined, limit: 6 },
    jobs: [first, second],
  });
});

it("retains disclosure filters when wider search only finds verified roles", async () => {
  const query = querySchema.parse({
    q: "search",
    location: "test city",
    salaryDisclosure: "stated",
    workAuthorizationDisclosure: "stated",
    cursor: "discard-me",
  });
  const eligible = preview();
  const list = vi
    .fn<CatalogClient["list"]>()
    .mockResolvedValueOnce(page())
    .mockResolvedValueOnce(page())
    .mockResolvedValueOnce(
      page([
        preview({ isDemo: true }),
        preview({ employerCheck: { status: "not-listed", checkedAt } }),
        eligible,
      ]),
    );
  const suggestion = await suggestJobSearch({ list }, query, signal);
  expect(suggestion).toEqual({
    kind: "recent",
    query: querySchema.parse({
      sort: "newest",
      freshness: "recent-validation",
      salaryDisclosure: "stated",
      workAuthorizationDisclosure: "stated",
      limit: 6,
    }),
    jobs: [eligible],
  });
  expect(list.mock.calls.every(([adjusted]) => adjusted.cursor === undefined)).toBe(true);
  expect(query.location).toBe("test city");
});

it("keeps the highest-priority successful single change without broadening other filters", async () => {
  const first = preview();
  const second = preview();
  const list = vi
    .fn<CatalogClient["list"]>()
    .mockResolvedValueOnce(page([first]))
    .mockResolvedValueOnce(page([second]));
  const query = querySchema.parse({ level: "Mid", q: "engineer" });
  const suggestion = await suggestJobSearch({ list }, query, signal);
  expect(suggestion).toMatchObject({
    kind: "relaxed",
    filter: "level",
    query: { q: "engineer", level: undefined },
    jobs: [first],
  });
  expect(list).toHaveBeenCalledTimes(2);
});

it("suggests switching to the same preferred skill without changing the location or level", async () => {
  const required = querySchema.parse({
    requiredSkill: "agents",
    location: "Tokyo",
    level: "Mid",
    workAuthorizationDisclosure: "stated",
    cursor: "discard-me",
  });
  const eligible = preview();
  const list = vi
    .fn<CatalogClient["list"]>()
    .mockResolvedValue(page([preview({ isDemo: true }), eligible]));
  const suggestion = await suggestJobSearch({ list }, required, signal);
  const alternate = querySchema.parse({
    preferredSkill: "agents",
    location: "Tokyo",
    level: "Mid",
    workAuthorizationDisclosure: "stated",
    limit: 6,
  });
  expect(suggestion).toEqual({ kind: "preferred-skill", query: alternate, jobs: [eligible] });
  expect(list).toHaveBeenCalledTimes(1);
  expect(list.mock.calls[0][0]).toMatchObject(alternate);
});

it("tries dropping a single distinct keyword without weakening structured filters", async () => {
  const query = querySchema.parse({
    q: "retrieval retrieval engineer enginer",
    location: "Tokyo",
    workplace: "Remote",
    freshness: "recent-validation",
    requiredSkill: "rag",
    salaryDisclosure: "stated",
    workAuthorizationDisclosure: "stated",
    cursor: "discard-me",
  });
  const eligible = preview();
  const list = vi
    .fn<CatalogClient["list"]>()
    .mockImplementation(async (candidate) =>
      candidate.q === "retrieval engineer" ? page([preview({ isDemo: true }), eligible]) : page(),
    );
  const suggestion = await suggestJobSearch({ list }, query, signal);
  const adjusted = { ...query, q: "retrieval engineer", cursor: undefined, limit: 6 };
  expect(suggestion).toEqual({
    kind: "keyword",
    removed: "enginer",
    query: adjusted,
    jobs: [eligible],
  });
  expect(list.mock.calls.map(([candidate]) => candidate)).toEqual([
    adjusted,
    { ...adjusted, q: "retrieval enginer" },
    { ...adjusted, q: "engineer enginer" },
  ]);
});

it.each(["employer-confirmed", "recent-validation"])(
  "previews a search without %s only when the other filters match",
  async (freshness) => {
    const query = querySchema.parse({
      freshness,
      preferredSkill: "sql",
      location: "Taipei",
      sort: "newest",
      workAuthorizationDisclosure: "stated",
      salaryDisclosure: "stated",
      cursor: "old",
    });
    const older = preview({ lastValidatedAt: null });
    const list = vi
      .fn<CatalogClient["list"]>()
      .mockImplementation(async (candidate) =>
        candidate.freshness
          ? page()
          : page([
              preview({ isDemo: true }),
              preview({ employerCheck: { status: "not-listed" } }),
              preview({ freshness: "uncertain" }),
              { ...preview(), expiresAt: checkedAt },
              older,
            ]),
      );
    expect(await suggestJobSearch({ list }, query, signal)).toEqual({
      kind: "without-verification",
      query: { ...query, freshness: undefined, cursor: undefined, limit: 6 },
      jobs: [older],
    });
    expect(query.freshness).toBe(freshness);
    expect(query.cursor).toBe("old");
  },
);

it("stops after a failed search instead of requesting a broader preview", async () => {
  const query = querySchema.parse({ specialization: "data-engineering" });
  const list = vi
    .fn<CatalogClient["list"]>()
    .mockRejectedValueOnce(new TypeError("Load failed"))
    .mockResolvedValue(page([preview()]));

  expect(await suggestJobSearch({ list }, query, signal)).toBeNull();
  expect(list).toHaveBeenCalledTimes(1);
});

it("still offers a broader preview when the narrower search returned no matches", async () => {
  const query = querySchema.parse({ specialization: "data-engineering" });
  const list = vi
    .fn<CatalogClient["list"]>()
    .mockResolvedValueOnce(page())
    .mockResolvedValue(page([preview()]));

  expect((await suggestJobSearch({ list }, query, signal))?.kind).toBe("recent");
  expect(list).toHaveBeenCalledTimes(2);
});

it("keeps a successful sibling preview when another request in its batch fails", async () => {
  const query = querySchema.parse({ location: "Taipei", workplace: "Remote" });
  const list = vi
    .fn<CatalogClient["list"]>()
    .mockRejectedValueOnce(new Error("Unavailable"))
    .mockResolvedValue(page([preview()]));

  expect(await suggestJobSearch({ list }, query, signal)).toMatchObject({
    kind: "relaxed",
    filter: "workplace",
  });
  expect(list).toHaveBeenCalledTimes(2);
});

it("never suggests dropping verification for a failed or cancelled lookup", async () => {
  const query = querySchema.parse({ freshness: "recent-validation" });
  const list = vi.fn<CatalogClient["list"]>().mockRejectedValue(new Error("Unavailable"));
  expect(await suggestJobSearch({ list }, query, signal)).toBeNull();
  list.mockReset().mockResolvedValue(page([preview()]));
  expect(await suggestJobSearch({ list }, query, AbortSignal.abort())).toBeNull();
  expect(list).not.toHaveBeenCalled();
});

it("previews a recognized topic before discarding verification or location filters", async () => {
  const query = querySchema.parse({
    q: "ＡＩ エージェント",
    location: "Taipei",
    workplace: "Hybrid",
    salaryDisclosure: "stated",
    workAuthorizationDisclosure: "stated",
    freshness: "employer-confirmed",
    cursor: "old-page",
  });
  const current = preview({ employerCheck: { status: "listed", checkedAt } });
  const conflict = {
    ...current,
    sources: [
      ...current.sources,
      ...preview({ employerCheck: { status: "not-listed", checkedAt } }).sources,
    ],
  };
  const list = vi
    .fn<CatalogClient["list"]>()
    .mockResolvedValue(page([preview(), preview({ isDemo: true }), conflict, current]));
  const adjusted = { ...query, q: "agent", cursor: undefined };
  expect(await suggestJobSearch({ list }, query, signal)).toEqual({
    kind: "topic",
    query: adjusted,
    jobs: [current],
  });
  expect(list).toHaveBeenCalledExactlyOnceWith({ ...adjusted, limit: 6 }, expect.any(AbortSignal));
  expect(query.q).toBe("ai エージェント");
});

it("skips a related topic when it has no usable listings", async () => {
  const query = querySchema.parse({ q: "提示詞", location: "Tokyo" });
  const list = vi
    .fn<CatalogClient["list"]>()
    .mockResolvedValueOnce(page([preview({ isDemo: true }), preview({ freshness: "uncertain" })]))
    .mockResolvedValue(page([preview()]));
  expect((await suggestJobSearch({ list }, query, signal))?.kind).toBe("relaxed");
  expect(list.mock.calls[0][0].q).toBe("prompt");
});
