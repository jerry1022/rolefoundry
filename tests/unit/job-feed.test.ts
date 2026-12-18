import { expect, it } from "vitest";
import { jobFeedQuery, jobFeedXml } from "../../src/modules/jobs/feed";
import { jobFeedHref } from "../../src/modules/jobs/search-link";
import { exampleOpening } from "../support/example-opening";

const site = "https://example.org";
const now = Date.parse("2026-12-02T00:00:00Z");
const query = jobFeedQuery(new URLSearchParams("q=AI&location=Tokyo&salaryDisclosure=stated"))!;
it("canonicalizes public job filters and excludes private state and pagination", () => {
  expect(query).toEqual({
    q: "ai",
    location: "Tokyo",
    salaryDisclosure: "stated",
    sort: "newest",
    limit: 20,
  });
  const href = jobFeedHref({ ...query, limit: 48, cursor: "private" });
  expect(href).toBe("/jobs/feed.xml?q=ai&location=Tokyo&sort=newest&salaryDisclosure=stated");
  expect(jobFeedQuery(new URL(href, site).searchParams)).toEqual(query);
  for (const invalid of [
    "q=a&q=b",
    "cursor=private",
    "limit=50",
    "owner=abc",
    "requiredSkill=a&preferredSkill=b",
    "sort=oldest",
  ])
    expect(jobFeedQuery(new URLSearchParams(invalid))).toBeNull();
});
it("escapes channel and item text and includes only minimal role facts", () => {
  const role = exampleOpening();
  const xml = jobFeedXml(
    [{ ...role, title: "R&D <Model> 🚀\u0000", company: "A's", location: 'Taipei "TW"' }],
    { ...query, q: "<ml> & model" },
    site,
    now,
  );
  expect(xml).toContain("&lt;ml&gt; &amp; model");
  expect(xml).toContain("R&amp;D &lt;Model&gt; 🚀 · A&apos;s · Taipei &quot;TW&quot;");
  expect(xml).toContain("Salary disclosed");
  expect(xml).toContain('<guid isPermaLink="true">' + site + "/roles/" + role.id + "/</guid>");
  expect(xml).toContain("utm_source=rolefoundry_feed&amp;utm_medium=rss");
  expect(xml).toContain("<pubDate>Tue, 01 Dec 2026 00:00:00 GMT</pubDate>");
  for (const absent of [
    role.summary,
    role.sources[0].url,
    role.versionId,
    role.requirements[0].text,
    "\u0000",
  ])
    expect(xml).not.toContain(absent);
});
it("excludes duplicates, demos, stale sources and unavailable listings", () => {
  const role = exampleOpening(),
    source = role.sources[0];
  const xml = jobFeedXml(
    [
      exampleOpening({ sources: [{ ...source, isDemo: true }] }),
      exampleOpening({ sources: [{ ...source, freshness: "uncertain" }] }),
      exampleOpening({
        sources: [{ ...source, employerCheck: { status: "not-listed", checkedAt: null } }, source],
      }),
      exampleOpening({ expiresAt: new Date(now).toISOString() }),
      exampleOpening({ publishedAt: new Date(now + 1000).toISOString() }),
      role,
      role,
    ],
    query,
    site,
    now,
  );
  expect(xml.match(/<item>/g)).toHaveLength(1);
  expect(xml).toContain(role.id);
  expect(jobFeedXml([], query, site, now)).not.toContain("<item>");
  expect(
    jobFeedXml(
      Array.from({ length: 21 }, () => exampleOpening()),
      query,
      site,
      now,
    ).match(/<item>/g),
  ).toHaveLength(20);
});
