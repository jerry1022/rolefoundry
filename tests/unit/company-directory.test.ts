import { it, expect, vi } from "vitest";
import {
  companySkills,
  groupCompanies,
  loadCompanyDirectory,
} from "../../src/modules/jobs/company-directory";
import { exampleOpening } from "../support/example-opening";

const query = { q: "retrieval", location: "Taipei", limit: 20 };
const clock = () => Date.parse("2026-12-05T00:00:00Z");

it("preserves search filters across pages and ranks companies by their newest job", async () => {
  const a = exampleOpening({ company: "Example Inc" });
  const b = exampleOpening({ company: "Example Inc UK" });
  const c = exampleOpening({ company: "Ｅxample   INC" });
  const list = vi
    .fn()
    .mockResolvedValueOnce({ data: [a, b], revision: 3, nextCursor: "after" })
    .mockResolvedValueOnce({ data: [b, c], revision: 3, nextCursor: null });
  const data = await loadCompanyDirectory({ list }, { ...query, cursor: "ignored" }, clock);
  expect(list).toHaveBeenNthCalledWith(1, { ...query, limit: 50, sort: "newest" });
  expect(list).toHaveBeenNthCalledWith(2, { ...query, limit: 50, sort: "newest", cursor: "after" });
  expect(data.partial).toBe(false);
  expect(groupCompanies(data.openings).map((g) => g.roles.map((r) => r.id))).toEqual([
    [a.id, c.id],
    [b.id],
  ]);
  expect(JSON.stringify(data)).not.toContain(a.summary);
  expect(JSON.stringify(data)).not.toContain(a.sources[0].url);
});

it("hides demos, expired, uncertain and delisted jobs and distinguishes recent verification", async () => {
  const a = exampleOpening(),
    source = a.sources[0];
  const checked = exampleOpening({
    sources: [{ ...source, lastValidatedAt: "2026-12-04T07:00:00Z" }],
  });
  const hidden = [
    exampleOpening({ sources: [{ ...source, isDemo: true }] }),
    exampleOpening({ expiresAt: "2026-12-02T12:00:00Z" }),
    exampleOpening({ sources: [{ ...source, freshness: "uncertain" }] }),
    exampleOpening({
      sources: [{ ...source, employerCheck: { status: "not-listed", checkedAt: null } }],
    }),
    exampleOpening({ publishedAt: "2027-01-01T00:00:00Z" }),
  ];
  const list = vi
    .fn()
    .mockResolvedValue({ revision: 4, nextCursor: null, data: [...hidden, a, checked] });
  const data = await loadCompanyDirectory({ list }, query, clock);
  expect(data.openings.map((r) => [r.id, r.recent])).toEqual([
    [a.id, false],
    [checked.id, true],
  ]);
});

it("marks interruptions and never mixes catalog revisions", async () => {
  const a = exampleOpening(),
    b = exampleOpening();
  const page = { data: [a], revision: 1, nextCursor: "one" };
  const list = vi
    .fn()
    .mockResolvedValueOnce(page)
    .mockResolvedValueOnce({ data: [b], revision: 2, nextCursor: null });
  const result = await loadCompanyDirectory({ list }, query, clock);
  expect(result.partial).toBe(true);
  expect(result.openings.map((j) => j.id)).toEqual([a.id]);
  const repeated = vi.fn().mockResolvedValue(page);
  expect((await loadCompanyDirectory({ list: repeated }, query, clock)).partial).toBe(true);
  expect(repeated).toHaveBeenCalledTimes(2);
  const interrupted = vi.fn().mockResolvedValueOnce(page).mockRejectedValue(Error("offline"));
  expect((await loadCompanyDirectory({ list: interrupted }, query, clock)).partial).toBe(true);
  await expect(loadCompanyDirectory({ list: interrupted }, query, clock)).rejects.toThrow(
    "offline",
  );
});

it("ranks mandatory skills by distinct employers and keeps one exercise per employer", async () => {
  const base = exampleOpening().requirements[0];
  const sql = {
    ...base,
    skills: ["sql"],
    skillLabels: { sql: "SQL" },
    skillLabelsZhTw: { sql: "結構化查詢語言" },
  };
  const optional = { ...base, priority: "preferred" as const, skills: ["agents"] };
  const newest = exampleOpening({ company: "A", requirements: [optional, sql, base, base, sql] });
  const other = exampleOpening({ company: "B", requirements: [sql] });
  const list = vi.fn().mockResolvedValue({
    data: [newest, exampleOpening({ company: "a" }), exampleOpening({ company: "Ａ" }), other],
    revision: 1,
    nextCursor: null,
  });
  const directory = await loadCompanyDirectory({ list }, query, clock);
  const rows = companySkills(directory.openings);
  expect(rows.map((row) => [row.skill, row.count, row.examples.size])).toEqual([
    ["sql", 2, 2],
    ["python", 3, 1],
  ]);
  expect(rows[0].zh).toBe("結構化查詢語言");
  expect(rows[0].examples.get("a")).toMatchObject({
    role: { id: newest.id, versionId: newest.versionId },
    index: 1,
  });
  expect(rows[1].examples.get("a")?.index).toBe(2);
  expect(JSON.stringify(directory)).not.toContain(base.text);
  expect(companySkills(directory.openings.slice(1)).map((row) => row.skill)).toEqual([
    "python",
    "sql",
  ]);
});

it("offers checks for older canonical employer links without sharing query strings or source internals", async () => {
  const source = { ...exampleOpening().sources[0], rightsSummary: "Internal fixture rights note" };
  const url = "https://job-boards.greenhouse.io/example/jobs/4242";
  const simple = exampleOpening({ sources: [{ ...source, url }] });
  const tagged = exampleOpening({ sources: [{ ...source, url: url + "?ref=private" }] });
  const recent = exampleOpening({
    sources: [{ ...source, url, lastValidatedAt: "2026-12-04T00:00:00Z" }],
  });
  const list = vi
    .fn()
    .mockResolvedValue({ data: [simple, tagged, recent], revision: 3, nextCursor: null });
  const data = await loadCompanyDirectory({ list }, query, clock);
  expect(data.openings[0].direct).toEqual({
    id: source.id,
    url,
    specialization: simple.specialization,
  });
  expect(data.openings[1].direct).toBeUndefined();
  expect(data.openings[2].direct).toBeUndefined();
  expect(JSON.stringify(data)).not.toContain("private");
  expect(JSON.stringify(data)).not.toContain(source.rightsSummary);
});

it("uses one directory snapshot for guides while keeping every additional search constraint", async () => {
  const list = vi.fn().mockResolvedValue({ data: [], revision: 3, nextCursor: null });
  const directory = vi.fn().mockResolvedValue({ data: [], partial: false });
  const guide = { q: "", requiredSkill: "sql", limit: 20 };
  expect((await loadCompanyDirectory({ list, directory }, guide, clock)).partial).toBe(false);
  expect(directory).toHaveBeenCalledWith("sql");
  expect(list).not.toHaveBeenCalled();
  for (const filter of [
    { q: "query" },
    { location: "Taipei" },
    { workplace: "Remote" as const },
    { salaryDisclosure: "stated" as const },
    { freshness: "employer-confirmed" as const },
  ]) {
    await loadCompanyDirectory({ list, directory }, { ...guide, ...filter }, clock);
    expect(list).toHaveBeenLastCalledWith({ ...guide, ...filter, sort: "newest", limit: 50 });
  }
  expect(directory).toHaveBeenCalledTimes(1);
  directory.mockRejectedValueOnce(Error("missing RPC"));
  await loadCompanyDirectory({ list, directory }, guide, clock);
  expect(list).toHaveBeenLastCalledWith({ ...guide, sort: "newest", limit: 50 });
});

it("keeps sitemap coverage beyond a partial projection and uses a complete projection directly", async () => {
  const { publicRoleSitemap } = await import("../../src/modules/jobs/sitemap");
  const { companySnapshotSchema } = await import("../../src/modules/jobs/company-snapshot");
  const job = exampleOpening(),
    other = exampleOpening({ company: "Second" });
  const {
    id,
    versionId,
    title,
    company,
    location,
    workplace,
    specialization,
    expiresAt,
    publishedAt,
  } = job;
  const source = job.sources[0];
  const candidate = {
    id,
    versionId,
    title,
    company,
    location,
    workplace,
    specialization,
    expiresAt,
    publishedAt,
    salaryDisclosed: false,
    required: [],
    sources: [
      {
        id: source.id,
        isDemo: false,
        url: source.url,
        freshness: "current",
        lastValidatedAt: null,
      },
    ],
  };
  const snapshot = companySnapshotSchema.parse({ data: [candidate], partial: false });
  const directory = vi.fn().mockResolvedValue(snapshot);
  const list = vi.fn().mockResolvedValue({ data: [job, other], revision: 1, nextCursor: null });
  const origin = "https://example.com";
  expect(await publicRoleSitemap({ list, directory }, origin, clock())).toContainEqual({
    url: origin + "/roles/" + job.id + "/",
  });
  expect(list).not.toHaveBeenCalled();
  directory.mockResolvedValueOnce({ ...snapshot, partial: true });
  expect(await publicRoleSitemap({ list, directory }, origin, clock())).toContainEqual({
    url: origin + "/roles/" + other.id + "/",
  });
  expect(list).toHaveBeenCalledTimes(1);
  for (const data of [
    [candidate, candidate],
    [{ ...candidate, summary: "unrequested field" }],
    Array(301).fill(candidate),
  ]) {
    expect(companySnapshotSchema.safeParse({ data, partial: false }).success).toBe(false);
  }
});

it("requires both recent observations on the same source for course filters", async () => {
  const source = exampleOpening().sources[0];
  const checkedAt = "2026-12-04T07:00:00Z";
  const employerCheck = { status: "listed" as const, checkedAt };
  const confirmed = exampleOpening({
    sources: [{ ...source, lastValidatedAt: checkedAt, employerCheck }],
  });
  const separate = exampleOpening({
    sources: [
      { ...source, lastValidatedAt: checkedAt },
      { ...source, id: crypto.randomUUID(), lastValidatedAt: null, employerCheck },
    ],
  });
  const list = vi.fn().mockResolvedValue({
    revision: 1,
    nextCursor: null,
    data: [confirmed, separate],
  });
  const { openings } = await loadCompanyDirectory({ list }, query, clock);
  expect(openings[0]).toMatchObject({ recent: true, employerConfirmed: true, employerCheck });
  expect(openings[1]).toMatchObject({ recent: true, employerCheck });
  expect(openings[1].employerConfirmed).toBeFalsy();
});
