import { it, expect } from "vitest";
import {
  listeningResults,
  recommendationAnswer,
  recommendationSearch,
  rankingEvidence,
} from "../../src/lib/recommendation-work";
import { requirementWorkshop } from "../../src/lib/requirement-workshops";

it("treats missing tracks as misses at both cutoffs and retains the cohort regression", () => {
  expect(listeningResults(1, "all")).toEqual({ baseline: 3, candidate: 2, total: 8 });
  expect(listeningResults(3, "all")).toEqual({ baseline: 4, candidate: 6, total: 8 });
  expect(listeningResults(3, "new")).toEqual({ baseline: 3, candidate: 1, total: 3 });
  expect(listeningResults(3, "returning")).toEqual({ baseline: 1, candidate: 5, total: 5 });
  for (const k of [1, 3] as const) {
    const fromUrl = recommendationAnswer(new URLSearchParams(recommendationSearch(k, "ship")));
    expect(fromUrl).toEqual({ k, decision: "ship" });
    const text = rankingEvidence(fromUrl!, (key) => key);
    expect(text).toContain("Simulation only");
    expect(text).toContain("Eight fictional cases");
  }
});

it("accepts only a single complete ranking and no extra text", () => {
  for (const search of [
    "ranking=3-hold&ranking=1-ship",
    "ranking=1",
    "ranking=1-constructor",
    "ranking=3-ship-note",
    "ranking=2-hold",
    "ranking=1-__proto__",
    "ranking=01-hold",
  ]) {
    expect(recommendationAnswer(new URLSearchParams(search))).toBeUndefined();
  }
});

it("offers the ranking workshop only for specific recommendation work", () => {
  for (const text of ["Evaluate a recommender system.", "設計推薦系統", "協調フィルタリングの改善"])
    expect(requirementWorkshop({ text })?.path).toBe("/courses/recommendation-review/");
  for (const text of [
    "Prepare written recommendations",
    "Perform ML experiments",
    "推薦系統經驗不必",
  ])
    expect(requirementWorkshop({ text })).toBeUndefined();
});
