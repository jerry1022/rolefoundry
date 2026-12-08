export const ragOutcomes = ["supported", "unsupported", "abstained"] as const;
export type RagOutcome = (typeof ragOutcomes)[number];
export type RagCase = { id: number; expected: RagOutcome };
export type RagResult = Partial<Record<"baseline" | "reranked", RagOutcome>>;
export type RagResults = Partial<Record<number, RagResult>>;

const benchmarkCases = [
  { id: 1, expected: "supported" },
  { id: 2, expected: "supported" },
  { id: 3, expected: "supported" },
  { id: 4, expected: "supported" },
  { id: 5, expected: "supported" },
  { id: 6, expected: "abstained" },
] as const satisfies readonly RagCase[];

export function summarizeRagBenchmark(results: RagResults) {
  const cases = benchmarkCases.map((item) => ({ ...item, ...results[item.id] }));
  let paired = 0;
  let baselinePassed = 0;
  let rerankedPassed = 0;
  let regressions = 0;
  for (const { expected, baseline, reranked } of cases) {
    if (!baseline || !reranked) continue;
    paired++;
    const before = baseline === expected;
    const after = reranked === expected;
    baselinePassed += Number(before);
    rerankedPassed += Number(after);
    regressions += Number(before && !after);
  }
  return { cases, paired, baselinePassed, rerankedPassed, regressions };
}
