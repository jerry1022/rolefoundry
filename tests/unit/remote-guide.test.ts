import { expect, it, vi } from "vitest";
import { exampleOpening } from "../support/example-opening";
import {
  isAnywhere,
  remoteEvidence,
  remoteGuideHref,
  remoteMatches,
  remotePlaces,
  remoteOpenings,
  remoteQuery,
} from "../../src/modules/jobs/remote-guide";
import { publicRoleSitemap } from "../../src/modules/jobs/sitemap";
import { jobSearchHref } from "../../src/modules/jobs/search-link";
const stamp = "2026-12-03T12:00:00Z",
  now = Date.parse(stamp);
const source = { ...exampleOpening().sources[0], lastValidatedAt: stamp };
const one = exampleOpening({
  company: "One",
  location: "Taipei, Taiwan",
  sources: [source],
  salary: { min: null, max: 90000, currency: "USD", interval: "year" },
});
const two = exampleOpening({ company: "Two", location: "Anywhere", sources: [source] });
const three = exampleOpening({ location: "Anywhere in Canada", sources: [source] });

it("keeps remote location claims literal, including when a region follows Anywhere", () => {
  const rows = remoteOpenings([one, two, three], now);
  expect(remotePlaces(rows, false)[0]).toEqual({ name: "Anywhere", count: 1 });
  expect(remotePlaces(rows, true).every((choice) => choice.name !== "Anywhere")).toBe(true);
  expect(isAnywhere(" Worldwide ")).toBe(true);
  expect(isAnywhere("Global (EU hours)")).toBe(false);
  expect(isAnywhere("anywhere in Canada")).toBe(false);
  expect(isAnywhere(null)).toBe(false);
  expect(remoteMatches(rows, "台灣", true, false)).toEqual({
    explicit: [rows[0]],
    wider: [rows[1]],
  });
  expect(remoteMatches(rows, "加拿大", true, false)).toEqual({
    explicit: [rows[2]],
    wider: [rows[1]],
  });
  expect(remoteMatches(rows, "東京", true, false)).toEqual({ explicit: [], wider: [rows[1]] });
  expect(remoteMatches(rows, "", false, false).explicit).toEqual([rows[0], rows[2]]);
  expect(remoteMatches(rows, "", true, true).explicit).toEqual([rows[0]]);
  expect(remoteMatches(rows, "Anywhere", true, false)).toEqual({ explicit: [rows[1]], wider: [] });
  expect(jobSearchHref(remoteQuery(true))).toBe(
    "/jobs/?workplace=Remote&sort=newest&freshness=recent-validation&salaryDisclosure=stated",
  );
});
it("omits stale, nonremote and contradicted postings and sends only bounded evidence to the client", () => {
  const rules = "You must live in Poland and work within two time zones of Warsaw.";
  const job = exampleOpening({
    sources: [source],
    summary: "Unrelated text. " + rules + " Other facts.",
  });
  expect(remoteEvidence(job)).toBe(rules);
  expect(remoteEvidence(one)).toBeNull();
  expect(
    remoteEvidence({ ...one, summary: "Understand authorization and data residency in Europe." }),
  ).toBeNull();
  expect(remoteEvidence({ ...one, summary: "Applicants residing in Poland." })).toBe(
    "Applicants residing in Poland.",
  );
  const rows = remoteOpenings(
    [
      job,
      exampleOpening({ sources: [source], workplace: "Hybrid" }),
      exampleOpening(),
      exampleOpening({
        sources: [{ ...source, employerCheck: { status: "not-listed", checkedAt: stamp } }],
      }),
      exampleOpening({ sources: [{ ...source, isDemo: true }] }),
      exampleOpening({ sources: [{ ...source, freshness: "uncertain" }] }),
    ],
    now,
  );
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    checkedAt: stamp,
    employer: false,
    evidence: rules,
    focus: { skill: "python", index: 0 },
  });
  expect(JSON.stringify(rows)).not.toContain("Unrelated text");
  expect(rows[0]).not.toHaveProperty("sources");
  expect(
    remoteEvidence({ ...job, summary: "x".repeat(100) + " remote from Canada " + "y".repeat(500) })
      ?.length,
  ).toBeLessThan(230);
});
it("submits localized guide URLs only when multiple employers have recently checked remote roles", async () => {
  const catalog = (jobs: (typeof one)[]) => ({
    list: vi.fn().mockResolvedValue({ data: jobs, revision: 1, nextCursor: null }),
  });
  const origin = "https://jobs.test";
  const paths = (await publicRoleSitemap(catalog([one, two]), origin, now)).map((x) => x.url);
  for (const locale of ["en", "zh-TW", "ja"] as const)
    expect(paths).toContain(origin + remoteGuideHref(locale));
  expect(await publicRoleSitemap(catalog([one]), origin, now)).not.toContainEqual({
    url: origin + remoteGuideHref("en"),
  });
});
