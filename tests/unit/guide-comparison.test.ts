import { expect, it } from "vitest";
import { safeAnalyticsEvent } from "../../src/lib/analytics-url";
import {
  guideLocale,
  guideComparisonHref,
  shareGuideComparison,
  toggleGuidePick,
} from "../../src/modules/jobs/guide-comparison";
const origin = "https://example.org";
const [a, b, c, d] = Array.from({ length: 4 }, () => crypto.randomUUID());
it("keeps ordered picks local and caps a guide at three distinct public IDs", () => {
  const chosen = [a, b];
  expect(toggleGuidePick(chosen, a)).toEqual([b]);
  expect(toggleGuidePick(chosen, c)).toEqual([a, b, c]);
  expect(toggleGuidePick([a, b, c], d)).toEqual([a, b, c]);
  expect(chosen).toEqual([a, b]);
  for (const invalid of [
    [a],
    [a, a],
    [a, b, c, d],
    [a, "a private note"],
    [a, b + "&q=extra"],
    [a, b + "," + c],
  ]) {
    expect(shareGuideComparison(origin, "", invalid, "en")).toBeNull();
  }
  expect(guideLocale(["en", "ja"])).toBeUndefined();
  expect(guideLocale("zh-TW#draft")).toBeUndefined();
});
it("separates the comparison from the referral and leaves IDs and language out of analytics", () => {
  const path = "/compare/?jobs=" + [b, a, c].join(",") + "&lang=ja";
  const campaign = "utm_source=rolefoundry_share&utm_medium=referral&utm_campaign=guide_comparison";
  expect(guideComparisonHref([b, a, c], "ja")).toBe(path);
  const link = shareGuideComparison(origin, "/base", [b, a, c], "ja");
  expect(link).toBe(origin + "/base" + path + "&" + campaign);
  expect(
    safeAnalyticsEvent({ type: "pageview", url: link + "&q=private#local" }, origin)?.url,
  ).toBe(origin + "/base/compare/?" + campaign);
  expect(
    safeAnalyticsEvent({ type: "pageview", url: link + "&utm_campaign=private" }, origin)?.url,
  ).toBe(origin + "/base/compare/");
});
