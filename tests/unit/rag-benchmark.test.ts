import { expect, it } from "vitest";
import {
  parseRagCheckpoint,
  parseRagWorksheetCheckpoint,
  ragCheckpointMaxBytes,
  serializeRagCheckpoint,
  summarizeRagBenchmark,
} from "../../src/modules/learning/rag-benchmark";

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

it("restores paired and partially scored questions without changing their meaning", () => {
  const original = {
    1: { baseline: "supported", reranked: "unsupported" },
    6: { baseline: "abstained" },
  } as const;
  const serialized = serializeRagCheckpoint(original);
  const restored = parseRagCheckpoint(new TextEncoder().encode(serialized));
  expect(restored).toEqual(original);
  expect(summarizeRagBenchmark(restored)).toMatchObject({
    paired: 1,
    baselinePassed: 1,
    regressions: 1,
  });
});

it("rejects oversized checkpoints, unknown questions, and unexpected result fields", () => {
  expect(() => parseRagCheckpoint(new Uint8Array(ragCheckpointMaxBytes + 1))).toThrow();
  const bytes = (results: unknown) =>
    new TextEncoder().encode(
      JSON.stringify({
        format: "rolefoundry-rag-checkpoint",
        version: 1,
        results,
      }),
    );
  expect(() => parseRagCheckpoint(bytes({ 7: { baseline: "supported" } }))).toThrow();
  expect(() => parseRagCheckpoint(bytes({ 1: { baseline: "unknown" } }))).toThrow();
  expect(() =>
    parseRagCheckpoint(bytes({ 1: { baseline: "supported", question: "Private text" } })),
  ).toThrow();
});

it("round-trips both notes in a bounded version-two worksheet file", () => {
  const results = { 3: { baseline: "supported" } } as const;
  const notes = { setup: "檢".repeat(1000), next: "評".repeat(1000) };
  const content = new TextEncoder().encode(serializeRagCheckpoint(results, notes));
  expect(content.byteLength).toBeGreaterThan(4096);
  expect(content.byteLength).toBeLessThan(ragCheckpointMaxBytes);
  expect(parseRagWorksheetCheckpoint(content)).toEqual({ results, notes });
  expect(parseRagCheckpoint(content)).toEqual(results);
  expect(parseRagWorksheetCheckpoint(new TextEncoder().encode(serializeRagCheckpoint({})))).toEqual(
    { results: {} },
  );
  expect(() => serializeRagCheckpoint({}, { setup: "", next: "a".repeat(1001) })).toThrow();
  expect(() =>
    serializeRagCheckpoint(
      {},
      {
        setup: "A" + String.fromCharCode(0) + "B",
        next: "",
      },
    ),
  ).toThrow();
});
