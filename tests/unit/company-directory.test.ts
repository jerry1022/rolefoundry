import { it, expect, vi } from "vitest";
import { groupCompanies, loadCompanyDirectory } from "../../src/modules/jobs/company-directory";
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
