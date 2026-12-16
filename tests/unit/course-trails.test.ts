import { describe, expect, it } from "vitest";
import { courseTrailCopy } from "../../src/lib/course-trail-copy";
import { courseLessons } from "../../src/modules/learning/course-lessons";
import {
  courseTrailCourseHref,
  courseTrailFor,
  courseTrailForUrl,
  courseTrailHref,
  courseTrailIndexHref,
  courseTrailLocale,
  courseTrailOfficialUrl,
  courseTrailPracticeHref,
  courseTrails,
  featuredCourseTrails,
} from "../../src/modules/learning/course-trails";

describe("course study trails", () => {
  it("keeps translated prose identical to the public trail records", () => {
    expect(Object.keys(courseTrailCopy).sort()).toEqual(
      [...courseTrails.map((trail) => trail.slug)].sort(),
    );
    for (const trail of courseTrails) {
      const copy = courseTrailCopy[trail.slug];
      expect(copy.hook).toBe(trail.hook);
      expect(copy.detail).toBe(trail.detail);
      expect(copy.proof).toBe(trail.proof);
    }
  });

  it("rejects unsafe slugs and treats only fixed language suffixes as locales", () => {
    for (const slug of [
      "__proto__",
      "toString",
      "zh-tw",
      "ja",
      "rag-citations?x=1",
      "https://example.com",
      "",
    ]) {
      expect(courseTrailFor(slug)).toBeUndefined();
    }
    expect(courseTrailLocale(undefined)).toBe("en");
    expect(courseTrailLocale("zh-tw")).toBe("zh-TW");
    expect(courseTrailLocale("ja")).toBe("ja");
    expect(courseTrailLocale("en")).toBeNull();
    expect(courseTrailLocale("zh-TW")).toBeNull();
  });

  it.each(courseTrails)("links $slug to one official lesson and a local practice", (trail) => {
    expect(courseTrailHref(trail)).toBe(`/courses/trails/${trail.slug}/`);
    expect(courseTrailHref(trail, "zh-TW")).toBe(`/courses/trails/${trail.slug}/zh-tw/`);
    expect(courseTrailHref(trail, "ja")).toBe(`/courses/trails/${trail.slug}/ja/`);
    const official = new URL(courseTrailOfficialUrl(trail));
    expect(official.origin).toBe("https://www.deeplearning.ai");
    expect(official.pathname).toBe(courseLessons[trail.lesson].path);
    expect(official.search).toBe("");
    expect(official.hash).toBe("");
    for (const campaign of ["course_trail", "shared_course"] as const) {
      const url = new URL(courseTrailCourseHref(trail, campaign));
      expect(url.origin).toBe(official.origin);
      expect(url.pathname).toBe(official.pathname);
      expect(url.hash).toBe("");
      expect([...url.searchParams]).toEqual([
        ["utm_source", "rolefoundry"],
        ["utm_medium", "referral"],
        ["utm_campaign", campaign],
        ["utm_content", trail.slug],
      ]);
    }
    const practice = courseTrailPracticeHref(trail, "ja");
    expect(practice.startsWith("/courses/")).toBe(true);
    expect(practice).not.toMatch(/utm_|answer|private/i);
    expect(courseTrailForUrl(`${official.href}/?utm_source=elsewhere#part`)?.slug).toBe(trail.slug);
  });

  it("does not treat another host or a broken URL as a study trail", () => {
    const path = courseLessons[courseTrails[0].lesson].path;
    expect(courseTrailForUrl(`https://example.com${path}`)).toBeUndefined();
    expect(courseTrailForUrl("not a url")).toBeUndefined();
  });

  it("features the three interview questions and keeps index URLs language-specific", () => {
    expect(featuredCourseTrails.map((trail) => trail.slug)).toEqual([
      "rag-citations",
      "prompt-testing",
      "llm-latency",
    ]);
    expect(new Set(courseTrails.map((trail) => courseLessons[trail.lesson].path)).size).toBe(
      courseTrails.length,
    );
    expect(courseTrailIndexHref()).toBe("/courses/trails/");
    expect(courseTrailIndexHref("zh-TW")).toBe("/courses/trails/zh-tw/");
    expect(courseTrailIndexHref("ja")).toBe("/courses/trails/ja/");
  });
});
