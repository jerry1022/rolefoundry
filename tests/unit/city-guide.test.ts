import { it, expect, vi } from "vitest";
import { safeAnalyticsEvent } from "../../src/lib/analytics-url";
import { cityGuideHref, cityQuery, shareCity } from "../../src/modules/jobs/city-guide";
import { jobFeedHref, jobSearchHref, radarSearchHref } from "../../src/modules/jobs/search-link";
import { publicRoleSitemap } from "../../src/modules/jobs/sitemap";
import { exampleOpening } from "../support/example-opening";

const origin = "https://rolefoundry.example";
const now = Date.parse("2026-12-19T03:00:00Z");

it("includes city guides only for multiple confirmed employers and follows alternate locations", async () => {
  const source = exampleOpening().sources[0];
  const stamp = new Date(now - 10000).toISOString();
  const valid = {
    ...source,
    lastValidatedAt: stamp,
    employerCheck: { status: "listed" as const, checkedAt: stamp },
  };
  const multi = exampleOpening({
    company: "Example",
    location: "Taipei, Taiwan or Tokyo, Japan",
    sources: [valid],
  });
  const local = exampleOpening({ company: "Local", location: "臺北", sources: [valid] });
  const alias = exampleOpening({ company: "ＥＸＡＭＰＬＥ", location: "東京", sources: [valid] });
  const unverified = exampleOpening({
    company: "Unverified",
    location: "Tokyo",
    sources: [{ ...valid, lastValidatedAt: null }],
  });
  const missing = exampleOpening({
    company: "Missing",
    location: "Tokyo",
    sources: [{ ...valid, employerCheck: { status: "not-listed", checkedAt: stamp } }],
  });
  const list = vi
    .fn()
    .mockResolvedValue({
      revision: 1,
      data: [multi, local, alias, unverified, missing],
      nextCursor: null,
    });
  const urls = (await publicRoleSitemap({ list }, origin, now))
    .map((e) => e.url)
    .filter((url) => url.includes("/cities/"));
  expect(urls).toEqual(
    ["", "zh-tw/", "ja/"].map((suffix) => origin + "/jobs/cities/taipei/" + suffix),
  );
  expect(await publicRoleSitemap(null, origin, now)).not.toContainEqual({
    url: origin + cityGuideHref("taipei", "en"),
  });
});

it("links a single city and skill without placing filters in a public share", () => {
  const query = cityQuery("tokyo", "python");
  for (const href of [jobFeedHref(query), jobSearchHref(query), radarSearchHref(query)!]) {
    expect(Object.fromEntries(new URL(href, origin).searchParams)).toMatchObject({
      location: "Tokyo",
      requiredSkill: "python",
      freshness: "employer-confirmed",
    });
  }
  const shared = shareCity(origin, "tokyo", "ja");
  expect(shared).toBe(
    origin +
      "/jobs/cities/tokyo/ja/?utm_source=rolefoundry_share&utm_medium=referral&utm_campaign=city_jobs",
  );
  expect(
    safeAnalyticsEvent({ type: "pageview", url: shared + "&q=private#notes" }, origin)?.url,
  ).toBe(shared);
});
