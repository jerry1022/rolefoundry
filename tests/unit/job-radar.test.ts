import { it, expect, vi } from "vitest";
import { publishedJobSchema, type PublishedJob } from "../../src/modules/jobs/model";
import type { CatalogClient } from "../../src/modules/jobs/ports";
import {
  emptyRadarPreferences as base,
  radarPreferencesSchema,
  radarChecks,
  locationMatches,
  shortlistJobs,
  countRadarMatches,
  loadRadarCatalog,
  refreshRadarCatalog,
} from "../../src/modules/outcomes/radar";
function job(patch: Partial<PublishedJob> = {}): PublishedJob {
  return publishedJobSchema.parse({
    id: crypto.randomUUID(),
    versionId: crypto.randomUUID(),
    version: 1,
    revision: 1,
    company: "Authored",
    title: "AI engineer",
    track: "Engineering & data",
    specialization: "ai-llm-applications",
    location: "Australia",
    workplace: "Remote",
    level: "Senior",
    salary: null,
    summary: "An authored job used only for tests",
    responsibilities: [],
    requirements: [
      {
        text: "Python required",
        priority: "mandatory",
        skills: ["python"],
        sourceSkills: ["python"],
        skillLabels: { python: "Python" },
      },
    ],
    conditions: { workAuthorization: null, education: null, experienceYears: 3 },
    expiresAt: null,
    publishedAt: "2026-12-01T00:00:00Z",
    dictionaryVersion: 1,
    sourceDictionaryVersion: 1,
    sources: [
      {
        id: crypto.randomUUID(),
        name: "Fixture",
        publisher: "Fixture",
        url: "https://example.com/job",
        rightsSummary: "Authored",
        isDemo: false,
        freshness: "current",
        firstSeenAt: "2026-12-01T00:00:00Z",
        lastSeenAt: "2026-12-01T00:00:00Z",
        lastValidatedAt: null,
      },
    ],
    ...patch,
  });
}
it("requires the saved skill priority even when other unknowns are allowed", () => {
  const required = job();
  const preferred = job({ requirements: [{ ...required.requirements[0], priority: "preferred" }] });
  const both = job({ requirements: [...required.requirements, ...preferred.requirements] });
  const jobs = [required, preferred, both];
  expect(
    shortlistJobs(jobs, { ...base, requiredSkill: "python" })
      .map(({ job }) => job.id)
      .sort(),
  ).toEqual([required.id, both.id].sort());
  expect(
    shortlistJobs(jobs, { ...base, preferredSkill: "python" }).map(({ job }) => job.id),
  ).toEqual([preferred.id]);
  expect(
    radarPreferencesSchema.safeParse({ ...base, requiredSkill: "python", preferredSkill: "rag" })
      .success,
  ).toBe(false);
});
it("does not treat remote as location eligibility or US as a substring of Russia/Australia", () => {
  expect(locationMatches("Australia", "US")).toBe(false);
  expect(locationMatches("Russia", "US")).toBe(false);
  expect(locationMatches("Remote, US", "US")).toBe(true);
  expect(locationMatches("Taipei (Taiwan)", "Taiwan")).toBe(true);
  expect(locationMatches("C++ team", "C++")).toBe(true);
  expect(shortlistJobs([job()], { ...base, location: "Taiwan" })).toHaveLength(0);
  expect(
    shortlistJobs([job({ location: "Anywhere" })], { ...base, location: "Taiwan" }),
  ).toHaveLength(1);
  expect(
    shortlistJobs([job({ location: "Not worldwide" })], { ...base, location: "Taiwan" }),
  ).toHaveLength(0);
});
it("uses native location names in the radar without hiding unknown facts", () => {
  const result = shortlistJobs([job({ location: "Singapore" }), job({ location: "Remote" })], {
    ...base,
    location: "新加坡",
  });
  expect(result).toHaveLength(1);
  expect(result[0].job.location).toBe("Singapore");
  expect(result[0].job.conditions.workAuthorization).toBeNull();
  expect(radarChecks(job({ location: null }), { ...base, location: "シンガポール" })).toEqual([
    { field: "location", status: "unknown" },
  ]);
});
it("keeps salary uncertainty distinct from conflicts without currency or period conversions", () => {
  const salary = { min: 80000, max: 120000, currency: "USD", interval: "year" } as const;
  const p = { ...base, minimumSalary: 100000 };
  expect(radarChecks(job({ salary }), p)).toEqual([{ field: "salary", status: "unknown" }]);
  expect(radarChecks(job({ salary: { ...salary, min: 110000 } }), p)[0].status).toBe("match");
  expect(radarChecks(job({ salary: { ...salary, max: 90000 } }), p)[0].status).toBe("conflict");
  for (const s of [
    null,
    { ...salary, currency: "AUD" },
    { ...salary, interval: "month" as const },
    { ...salary, min: null },
  ])
    expect(radarChecks(job({ salary: s }), p)[0].status).toBe("unknown");
  expect(shortlistJobs([job({ salary })], { ...p, includeUnknown: false })).toHaveLength(0);
});
it("filters only declared constraints, excludes demo/expired data and orders deterministic results", () => {
  const newest = job({ publishedAt: "2026-12-03T00:00:00Z" }),
    older = job(),
    unknown = job({ workplace: null });
  const demo = job();
  demo.sources[0].isDemo = true;
  const expired = job({ expiresAt: "2026-12-01T00:00:00Z" });
  expect(
    shortlistJobs([unknown, older, demo, expired, newest], { ...base, workplaces: ["Remote"] }).map(
      (r) => r.job.id,
    ),
  ).toEqual([newest.id, older.id, unknown.id]);
  expect(
    countRadarMatches(
      [unknown, older, demo, expired, newest],
      { ...base, workplaces: ["Remote"], includeUnknown: false },
      Date.parse("2026-12-04"),
    ),
  ).toBe(2);
  expect(shortlistJobs([older], { ...base, experienceYears: 2 })).toHaveLength(0);
  expect(shortlistJobs([older], { ...base, query: "python engineer" })).toHaveLength(1);
  expect(radarPreferencesSchema.safeParse({ ...base, minimumSalary: -1 }).success).toBe(false);
  expect(radarPreferencesSchema.safeParse({ ...base, ownerId: crypto.randomUUID() }).success).toBe(
    false,
  );
});
it("scans more than one catalog page and rejects revision changes and cursor loops", async () => {
  const one = job(),
    two = job();
  const page = (data: PublishedJob[], nextCursor: string | null, revision = 1) => ({
    data,
    nextCursor,
    revision,
    recipe: "lexical-v1" as const,
    counts: {},
    appliedFilters: {},
  });
  const list = vi
    .fn()
    .mockResolvedValueOnce(page([one], "next"))
    .mockResolvedValueOnce(page([two], null));
  const client = { list, find: vi.fn() } as CatalogClient;
  const signal = new AbortController().signal;
  expect((await loadRadarCatalog(client, signal)).jobs).toHaveLength(2);
  expect(list.mock.calls[1][0].cursor).toBe("next");
  list.mockResolvedValueOnce(page([one], "next")).mockResolvedValueOnce(page([two], null, 2));
  await expect(loadRadarCatalog(client, signal)).rejects.toThrow("catalog changed");
  list.mockResolvedValue(page([one], "loop"));
  await expect(loadRadarCatalog(client, signal)).rejects.toThrow("repeated catalog cursor");
  let n = 0;
  list.mockImplementation(async () => page([one], `page-${++n}`));
  expect((await loadRadarCatalog(client, signal)).truncated).toBe(true);
});

it("requires the same permitted real source to be current and within the trailing 168 hours", () => {
  const now = Date.parse("2026-12-05T00:00:00Z");
  const prefs = { ...base, recentValidation: true as const };
  const valid = job();
  valid.sources[0].lastValidatedAt = new Date(now - 168 * 60 * 60 * 1000).toISOString();
  const uncertain = job();
  uncertain.sources[0].freshness = "uncertain";
  uncertain.sources[0].lastValidatedAt = "2026-12-04T00:00:00Z";
  uncertain.sources.push({ ...valid.sources[0], id: crypto.randomUUID(), isDemo: true });
  const old = job();
  old.sources[0].lastValidatedAt = new Date(now - 168 * 60 * 60 * 1000 - 1).toISOString();
  const future = job();
  future.sources[0].lastValidatedAt = new Date(now + 1).toISOString();
  const jobs = [valid, uncertain, old, future, job()];
  expect(countRadarMatches(jobs, prefs, now)).toBe(1);
  expect(shortlistJobs(jobs, prefs, now).map(({ job }) => job.id)).toEqual([valid.id]);
  expect(radarChecks(valid, prefs, now)).toContainEqual({ field: "source", status: "match" });
  expect(radarPreferencesSchema.safeParse({ ...base, recentValidation: false }).success).toBe(
    false,
  );
});

it("uses separate employer-confirmed pages before enforcing the scan limit", async () => {
  const first = job(),
    second = job();
  const list = vi
    .fn<CatalogClient["list"]>()
    .mockResolvedValueOnce({
      data: [first],
      nextCursor: "employer-cursor",
      revision: 2,
      recipe: "lexical-v1",
      counts: {},
      appliedFilters: { freshness: "employer-confirmed" },
    })
    .mockResolvedValueOnce({
      data: [second],
      nextCursor: null,
      revision: 2,
      recipe: "lexical-v1",
      counts: {},
      appliedFilters: { freshness: "employer-confirmed" },
    })
    .mockResolvedValueOnce({
      data: [],
      nextCursor: null,
      revision: 2,
      recipe: "lexical-v1",
      counts: {},
      appliedFilters: {},
    });
  const catalog = { list };
  const signal = new AbortController().signal;
  expect((await loadRadarCatalog(catalog, signal, { employerConfirmed: true })).jobs).toEqual([
    first,
    second,
  ]);
  expect(list.mock.calls.map(([request]) => request)).toEqual([
    { q: "", limit: 50, freshness: "employer-confirmed", sort: "newest" },
    {
      q: "",
      limit: 50,
      cursor: "employer-cursor",
      freshness: "employer-confirmed",
      sort: "newest",
    },
  ]);
  await expect(loadRadarCatalog(catalog, signal, { employerConfirmed: true })).rejects.toThrow(
    "requested employer filter",
  );
});

it("restarts a changed radar scan once, never mixing revisions or dropping skill filters", async () => {
  const stale = job(), latest = job();
  const page = (revision: number, data: PublishedJob[], nextCursor: string | null = null) => ({
    data, nextCursor, revision, appliedFilters: { requiredSkill: "python" },
  });
  const list = vi.fn()
    .mockResolvedValueOnce(page(12, [stale], "second"))
    .mockResolvedValueOnce(page(13, [latest]))
    .mockResolvedValueOnce(page(14, [latest]));
  const signal = new AbortController().signal;
  const filters = { requiredSkill: "python" };
  expect(await refreshRadarCatalog({ list }, signal, filters)).toEqual({
    revision: 14, jobs: [latest], truncated: false,
  });
  expect(list.mock.calls.map(([q]) => q.cursor)).toEqual([undefined, "second", undefined]);
  expect(list.mock.calls.every(([q, seen]) => q.requiredSkill === "python" && seen === signal)).toBe(true);
  list.mockReset();
  let version = 14;
  list.mockImplementation(async () => page(++version, [stale], "again"));
  await expect(refreshRadarCatalog({ list }, signal, filters)).rejects.toThrow("catalog changed");
  expect(list).toHaveBeenCalledTimes(4);
});

it("does not retry ordinary radar errors, repeated cursors or cancelled scans", async () => {
  const controller = new AbortController();
  const list = vi.fn().mockRejectedValueOnce(new Error("offline"));
  await expect(refreshRadarCatalog({ list }, controller.signal)).rejects.toThrow("offline");
  expect(list).toHaveBeenCalledTimes(1);
  list.mockReset().mockResolvedValue({ revision: 1, nextCursor: "loop", data: [], appliedFilters: {} });
  await expect(refreshRadarCatalog({ list }, controller.signal)).rejects.toThrow("repeated catalog cursor");
  expect(list).toHaveBeenCalledTimes(2);
  controller.abort();
  await expect(refreshRadarCatalog({ list }, controller.signal)).rejects.toMatchObject({name: "AbortError"});
  expect(list).toHaveBeenCalledTimes(2);
});
