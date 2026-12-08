import { z } from "zod";

export const ragOutcomes = ["supported", "unsupported", "abstained"] as const;
export type RagOutcome = (typeof ragOutcomes)[number];
export type RagResult = Partial<Record<"baseline" | "reranked", RagOutcome>>;
export type RagResults = Partial<Record<number, RagResult>>;

const questionIds = ["1", "2", "3", "4", "5", "6"] as const;
const benchmarkCases: readonly { id: number; expected: RagOutcome }[] = questionIds.map((id) => ({
  id: Number(id),
  expected: id === "6" ? "abstained" : "supported",
}));

export const ragCheckpointMaxBytes = 4096;
const outcome = z.enum(ragOutcomes);
const checkpoint = z.strictObject({
  format: z.literal("rolefoundry-rag-checkpoint"),
  version: z.literal(1),
  results: z.partialRecord(
    z.enum(questionIds),
    z.strictObject({ baseline: outcome.optional(), reranked: outcome.optional() }),
  ),
});

export function serializeRagCheckpoint(results: RagResults) {
  return JSON.stringify(
    checkpoint.parse({ format: "rolefoundry-rag-checkpoint", version: 1, results }),
    null,
    2,
  );
}

export function parseRagCheckpoint(bytes: Uint8Array): RagResults {
  if (bytes.byteLength > ragCheckpointMaxBytes) throw new Error("Invalid RAG checkpoint.");
  return checkpoint.parse(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)))
    .results;
}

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
