import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import aliases from "../../src/modules/jobs/location-aliases.json";
import { locationMatches, missingReviewCountries } from "../../src/modules/jobs/location";
it("recognizes each curated spelling in both directions without changing the source", () => {
  for (const group of aliases)
    for (const a of group)
      for (const b of group) expect(locationMatches(`Hybrid · ${a}`, b), `${a} / ${b}`).toBe(true);
  expect(locationMatches("Ｓｉｎｇａｐｏｒｅ", "新加坡")).toBe(true);
});
it("uses whole names and keeps geographic hierarchy and eligibility out of synonyms", () => {
  for (const location of [
    "Australia",
    "Russia",
    "Austin",
    "Remote",
    "Anywhere",
    "Seoul",
    "Not Singaporean",
  ])
    expect(locationMatches(location, "US")).toBe(false);
  expect(locationMatches("Singaporean", "新加坡")).toBe(false);
  expect(locationMatches("Tokyo", "日本")).toBe(false);
  expect(locationMatches("Seoul", "韓國")).toBe(false);
  expect(locationMatches("North Korea", "韓国")).toBe(false);
  expect(locationMatches("Korea", "韓国")).toBe(false);
  expect(locationMatches("Remote", "新加坡")).toBe(false);
  expect(locationMatches("C++ team", "C++")).toBe(true);
  expect(locationMatches("Taipei", "tai")).toBe(false);
  expect(locationMatches("Anything", "")).toBe(false);
});
it("keeps the database's reviewed aliases identical to browser/radar names", () => {
  const migration = readFileSync(
    new URL("../../supabase/migrations/20261204090000_location_aliases.sql", import.meta.url),
    "utf8",
  );
  const payload = migration.match(/\$aliases\$(.*?)\$aliases\$/s)?.[1];
  expect(JSON.parse(payload!)).toEqual(aliases);
});

it("flags confirmed-city candidates for editorial country review without changing exact search", () => {
  expect(missingReviewCountries("Taipei - Neihu")).toEqual(["Taiwan"]);
  expect(missingReviewCountries("臺北 · 內湖")).toEqual(["Taiwan"]);
  expect(missingReviewCountries("Tokyo; Taipei, Taiwan")).toEqual(["Japan"]);
  expect(missingReviewCountries("Taipei; 東京")).toEqual(["Taiwan", "Japan"]);
  for (const location of ["Taipei, Taiwan", "東京・日本", "Singapore", "Remote", "", "Tokyoite"]) {
    expect(missingReviewCountries(location)).toEqual([]);
  }
  expect(locationMatches("Taipei - Neihu", "Taiwan")).toBe(false);
});
