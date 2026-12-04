import { it, expect } from "vitest";
import { portfolioBrief } from "../../src/modules/outcomes/projects";
it("fits a two-week owner budget and preserves requirement provenance without claiming results", () => {
  for (const weeklyHours of [1, 2, 5, 80]) {
    const plan = portfolioBrief({
      requirement: "Authored Python evaluation requirement",
      weeklyHours,
      locale: "en",
    });
    expect(plan.totalMinutes).toBeLessThanOrEqual(weeklyHours * 120);
    expect(plan.totalMinutes).toBeLessThanOrEqual(720);
    expect(plan.steps.reduce((n, s) => n + s.minutes, 0)).toBe(plan.totalMinutes);
    expect(plan.steps.every((s) => s.minutes > 0)).toBe(true);
    expect(plan.readme).toContain("> Authored Python evaluation requirement");
    expect(plan.readme).toContain("no results are claimed yet");
  }
  expect(() => portfolioBrief({ requirement: "Authored", weeklyHours: 0, locale: "en" })).toThrow();
});
it("provides trilingual acceptance criteria and README scaffolds", () => {
  for (const locale of ["en", "zh-TW", "ja"] as const) {
    const plan = portfolioBrief({ requirement: "Quoted requirement", weeklyHours: 1, locale });
    expect(plan.steps).toHaveLength(3);
    expect(plan.readme).toContain("Quoted requirement");
    if (locale !== "en") expect(plan.scope).not.toContain("Choose one small");
  }
});
