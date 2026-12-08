import { expect, test } from "vitest";
import { ragStarterDataset } from "../../src/lib/rag-starter-dataset";
import { summarizeRagBenchmark } from "../../src/modules/learning/rag-benchmark";

test("starter cases match the worksheet and cite their corpus by document", () => {
  const dataset = ragStarterDataset("en", (value) => value);
  expect(dataset.cases.map(({ id, expected }) => ({ id, expected }))).toEqual(
    summarizeRagBenchmark({}).cases,
  );
  for (const { expected, reference } of dataset.cases) {
    if (expected === "abstained") {
      expect(reference).toBeNull();
    } else {
      expect(reference).not.toBeNull();
      const document = dataset.documents.find(({ id }) => id === reference?.documentId);
      expect(document?.text.split("\n")).toContain(reference?.passage);
    }
  }
});
