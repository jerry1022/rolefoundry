import { it, expect, vi } from "vitest";
import { exampleOpening } from "../support/example-opening";
import {
  earlyGuideHref,
  earlyMatches,
  earlyOpenings,
  earlyQuery,
  loadEarlyGuide,
} from "../../src/modules/jobs/early-career";
import { jobFeedHref } from "../../src/modules/jobs/search-link";
const stamp = "2026-12-05T11:00:00Z";
const now = Date.parse(stamp);
const source = { ...exampleOpening().sources[0], lastValidatedAt: stamp };
const intern = exampleOpening({
  company: "One",
  level: "Intern",
  location: "Taipei, Taiwan",
  sources: [source],
});
const entry = exampleOpening({
  company: "Two",
  level: "Entry",
  location: "Tokyo",
  sources: [source],
});
const unknown = exampleOpening({ company: "Three", level: null, sources: [source] });
const role = (years: number | null, title = "ML Engineer") => ({
  ...unknown,
  id: crypto.randomUUID(),
  title,
  conditions: { ...unknown.conditions, experienceYears: years },
});
it("separates explicit levels from low numerical floors and never turns missing or alternative years into zero", () => {
  const a = role(0),
    b = role(2);
  const rows = earlyOpenings(
    [
      intern,
      entry,
      a,
      b,
      role(3),
      role(null),
      role(1, "Technical Lead"),
      role(1, "Senior Engineer"),
      { ...role(1), level: "Mid" },
      {
        ...role(2),
        requirements: [{ ...intern.requirements[0], text: "2 years of programming or a PhD" }],
      },
      {
        ...role(2),
        requirements: [
          { ...intern.requirements[0], text: "7+ years in ML, including 2 years of leadership" },
        ],
      },
      { ...intern, sources: [{ ...source, isDemo: true }] },
      { ...entry, sources: [{ ...source, lastValidatedAt: "2026-11-25T00:00:00Z" }] },
      { ...entry, expiresAt: "2026-12-01T00:00:00Z" },
    ],
    now,
  );
  expect(rows.map((r) => [r.id, r.group])).toEqual([
    [intern.id, "intern"],
    [entry.id, "entry"],
    [a.id, "years"],
    [b.id, "years"],
  ]);
  expect(earlyMatches(rows, "台北", false)).toEqual([rows[0]]);
  expect(earlyMatches(rows, "", true)).toEqual([]);
  expect(rows[0].focus).toBe(0);
  expect(rows[0].education).toBeUndefined();
  expect(earlyGuideHref("ja")).toBe("/jobs/early-career/ja/");
  expect(jobFeedHref(earlyQuery("Intern"))).toBe(
    "/jobs/feed.xml?level=Intern&sort=newest&freshness=recent-validation",
  );
});
it("requires a complete same-revision window and two employers for discovery", async () => {
  const page = { data: [intern], revision: 5, nextCursor: "next" };
  const list = vi
    .fn()
    .mockResolvedValueOnce(page)
    .mockResolvedValueOnce({ data: [entry], revision: 6 });
  const partial = await loadEarlyGuide({ list }, () => now);
  expect(partial).toMatchObject({ partial: true, indexable: false, unavailable: false });
  expect(partial.openings.map((r) => r.id)).toEqual([intern.id]);
  expect(list).toHaveBeenNthCalledWith(2, {
    q: "",
    limit: 50,
    cursor: "next",
    sort: "newest",
    freshness: "recent-validation",
  });
  list.mockResolvedValueOnce({ data: [intern, entry], revision: 5 });
  expect((await loadEarlyGuide({ list }, () => now)).indexable).toBe(true);
  list.mockResolvedValueOnce({ data: [intern, { ...entry, company: "One" }], revision: 5 });
  expect((await loadEarlyGuide({ list }, () => now)).indexable).toBe(false);
  list.mockRejectedValueOnce(new Error("unavailable"));
  expect(await loadEarlyGuide({ list }, () => now)).toMatchObject({
    unavailable: true,
    indexable: false,
  });
});

it("keeps the exact internship commitment and finds untagged technical practice without using preferred skills", () => {
  const item = intern.requirements[0];
  const openings = earlyOpenings(
    [
      "Commit to three days (24 hours) per week for at least six months.",
      "Must be available for a 3-month on-site internship.",
      "Preferred duration: at least 6 months.",
      "The duration of the internship is 12 weeks.",
    ].map((text) => ({
      ...intern,
      requirements: [
        { ...item, text: "The pay is $20 per hour.", skills: [] },
        { ...item, text: "Basic programming and algorithms.", skills: [] },
        { ...item, text: text + " Other terms may apply.", skills: [] },
        { ...item, priority: "preferred" as const },
      ],
    })),
    now,
  );
  expect(openings.map((row) => row.focus)).toEqual([1, 1, 1, 1]);
  expect(openings.map((row) => row.commitment)).toEqual([
    "Commit to three days (24 hours) per week for at least six months.",
    "Must be available for a 3-month on-site internship.",
    "Preferred duration: at least 6 months.",
    "The duration of the internship is 12 weeks.",
  ]);
});
