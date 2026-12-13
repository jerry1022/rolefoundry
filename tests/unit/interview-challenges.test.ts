import { existsSync } from "node:fs";
import { describe, it, expect } from "vitest";
import {
  challengeCourseHref,
  challenges,
  challengeFor,
  challengeHref,
  challengePoster,
} from "../../src/modules/learning/interview-challenges";
import { courseLessons } from "../../src/modules/learning/course-lessons";

describe("public interview challenges", () => {
  it("accepts only fixed identifiers, including when the incoming string looks like a URL", () => {
    for (const slug of [
      "__proto__",
      "toString",
      "rag-citations?answer=A",
      "https://example.com",
      "../",
      "",
    ]) {
      expect(challengeFor(slug)).toBeUndefined();
    }
    expect(new Set(challenges.map((item) => challengeHref(item))).size).toBe(challenges.length);
  });
  it.each(challenges)("offers $slug cards only on the site printed on the QR code", (item) => {
    for (const locale of ["en", "zh-TW", "ja"] as const) {
      expect(challengePoster(item, locale, "https://example.org")).toBeNull();
      const path = challengePoster(item, locale, "https://rolefoundry.vercel.app");
      expect(path).toBe(`/challenges/${item.slug}-${locale.toLowerCase()}.jpg`);
      expect(existsSync("public" + path)).toBe(true);
    }
  });
  it.each(challenges)(
    "links $slug to a single official lesson topic with fixed referral fields",
    (item) => {
      expect(challengeFor(item.slug)).toBe(item);
      expect(challengeHref(item)).toMatch(/^\/courses\/challenges\/[a-z-]+\/$/);
      const url = new URL(challengeCourseHref(item));
      expect(url.origin).toBe("https://www.deeplearning.ai");
      expect(url.pathname).toBe(courseLessons[item.lesson].path);
      expect(url.hash).toBe("");
      expect([...url.searchParams]).toEqual([
        ["utm_source", "rolefoundry"],
        ["utm_medium", "referral"],
        ["utm_campaign", "interview_practice"],
        ["utm_content", item.slug],
      ]);
    },
  );
});
