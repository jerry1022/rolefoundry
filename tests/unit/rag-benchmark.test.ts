import { expect, it } from "vitest";
import { summarizeRagBenchmark } from "../../src/modules/learning/rag-benchmark";

it("counts only paired outcomes and expects abstention on the unanswerable question", () => {
  const result = summarizeRagBenchmark({
    1: { baseline: "supported", reranked: "unsupported" },
    2: { baseline: "unsupported", reranked: "supported" },
    3: { reranked: "supported" },
    6: { baseline: "supported", reranked: "abstained" },
  });
  expect(result).toMatchObject({ paired: 3, baselinePassed: 1, rerankedPassed: 2, regressions: 1 });
  expect(result.cases).toHaveLength(6);
  expect(result.cases[5]).toMatchObject({ expected: "abstained", reranked: "abstained" });
});

it("preserves a partial observation without reporting it as a failure", () => {
  const result = summarizeRagBenchmark({ 5: { baseline: "abstained" } });
  expect(result).toMatchObject({ paired: 0, baselinePassed: 0, rerankedPassed: 0, regressions: 0 });
  expect(result.cases[4]).toMatchObject({ baseline: "abstained", expected: "supported" });
});
