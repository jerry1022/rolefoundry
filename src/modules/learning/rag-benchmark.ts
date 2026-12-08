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

export const ragCheckpointMaxBytes = 8192;
export const ragCheckpointNoteMaxLength = 1000;

export function normalizeRagWorkshopNote(value: string) {
  return value
    .replace(/[\p{Cc}\p{Cs}]/gu, (character) =>
      character === "\n" || character === "\t" ? character : "",
    )
    .trim();
}

const note = z
  .string()
  .max(ragCheckpointNoteMaxLength)
  .refine((value) => normalizeRagWorkshopNote(value) === value.trim());
const checkpointNotes = z.strictObject({ setup: note, next: note });
type RagCheckpointNotes = z.infer<typeof checkpointNotes>;
export type RagWorksheetCheckpoint = { results: RagResults; notes?: RagCheckpointNotes };

const outcome = z.enum(ragOutcomes);
const checkpoint = z.strictObject({
  format: z.literal("rolefoundry-rag-checkpoint"),
  version: z.literal(1),
  results: z.partialRecord(
    z.enum(questionIds),
    z.strictObject({ baseline: outcome.optional(), reranked: outcome.optional() }),
  ),
});
const checkpointWithNotes = checkpoint.extend({
  version: z.literal(2),
  notes: checkpointNotes,
});
const checkpointDocument = z.discriminatedUnion("version", [checkpoint, checkpointWithNotes]);

export function serializeRagCheckpoint(results: RagResults, notes?: RagCheckpointNotes) {
  return JSON.stringify(
    checkpointDocument.parse({
      format: "rolefoundry-rag-checkpoint",
      results,
      ...(notes ? { version: 2, notes } : { version: 1 }),
    }),
    null,
    2,
  );
}

export function parseRagWorksheetCheckpoint(bytes: Uint8Array): RagWorksheetCheckpoint {
  if (bytes.byteLength > ragCheckpointMaxBytes) throw new Error("Invalid RAG checkpoint.");
  const document = checkpointDocument.parse(
    JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)),
  );
  return document.version === 2
    ? { results: document.results, notes: document.notes }
    : { results: document.results };
}

export function parseRagCheckpoint(bytes: Uint8Array): RagResults {
  return parseRagWorksheetCheckpoint(bytes).results;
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
