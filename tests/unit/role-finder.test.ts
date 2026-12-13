import { it, expect } from "vitest";
import { careerPathIds } from "../../src/modules/jobs/specializations";
import {
  firstCourse,
  rolePairs,
  roleFinderHref,
  sharedDirection,
  roleCourseHref,
} from "../../src/modules/learning/role-finder";

it("covers each career exactly once with a distinct alternative and fixed links", () => {
  expect([...rolePairs.flat()].sort()).toEqual([...careerPathIds].sort());
  for (const id of careerPathIds) {
    const step = firstCourse[id];
    const url = new URL(roleCourseHref(id));
    expect(url.origin).toBe("https://www.deeplearning.ai");
    expect(url.pathname).toBe(step.path);
    expect([...url.searchParams]).toEqual([
      ["utm_source", "rolefoundry"],
      ["utm_medium", "referral"],
      ["utm_campaign", "role_finder"],
    ]);
    expect([1, 2, 3]).toContain(step.prompt);
    for (const lang of ["en", "zh-TW", "ja"] as const) {
      const link = new URL(roleFinderHref(lang, id), "https://example.org");
      expect(link.search).toBe("");
      expect(sharedDirection(link.hash)).toBe(id);
    }
  }
});
it("ignores malformed or extra fields in shared role references", () => {
  for (const hash of [
    "#role=toString",
    "#role=__proto__",
    "#role=ai-research&copied=1",
    "#role=../x",
    "#role=AI-RESEARCH",
    "#role=ai-research/",
  ])
    expect(sharedDirection(hash)).toBeUndefined();
});
