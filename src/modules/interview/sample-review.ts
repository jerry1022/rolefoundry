import { summarizeRagBenchmark, type RagOutcome, type RagResults } from "../learning/rag-benchmark";

// Fictional paired runs over the six starter questions. Each value is the
// question whose reference was cited, or null when the model abstained.
const citations = [
  [1, 2],
  [2, 2],
  [4, 3],
  [3, 4],
  [5, 5],
  [null, null],
] as const;

export function sampleReview() {
  const results: RagResults = {};
  const rows = citations.map(([before, after], index) => {
    const id = index + 1;
    const outcome = (source: number | null): RagOutcome =>
      source === null ? "abstained" : source === id ? "supported" : "unsupported";
    const baseline = outcome(before),
      reranked = outcome(after);
    results[id] = { baseline, reranked };
    return { id, before, after, baseline, reranked };
  });
  const stats = summarizeRagBenchmark(results);
  return {
    stats,
    rows: rows.map((row, index) => {
      const expected = stats.cases[index].expected;
      const wasCorrect = row.baseline === expected;
      const nowCorrect = row.reranked === expected;
      return {
        ...row,
        change: wasCorrect === nowCorrect ? "unchanged" : wasCorrect ? "regressed" : "improved",
      } as const;
    }),
  };
}
