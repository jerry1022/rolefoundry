import { expect, it } from "vitest";
import { sampleReview } from "../../src/modules/interview/sample-review";
import { ragStarterDataset } from "../../src/lib/rag-starter-dataset";

it("replays the published six-question worksheet and accounts for every gain and loss", () => {
  const { rows, stats } = sampleReview();
  const { cases } = ragStarterDataset("en", (value) => value);
  expect(stats).toMatchObject({ paired: 6, baselinePassed: 4, rerankedPassed: 5, regressions: 1 });
  expect(rows.map((row) => row.change)).toEqual([
    "regressed",
    "unchanged",
    "improved",
    "improved",
    "unchanged",
    "unchanged",
  ]);
  for (const row of rows) {
    const reference = cases[row.id - 1].reference;
    expect(stats.cases[row.id - 1].expected).toBe(cases[row.id - 1].expected);
    for (const [id, outcome] of [
      [row.before, row.baseline],
      [row.after, row.reranked],
    ] as const) {
      if (id === null) {
        expect(reference).toBeNull();
        expect(outcome).toBe("abstained");
        continue;
      }
      const cited = cases[id - 1].reference?.passage;
      expect(cited).toBeTruthy();
      expect(outcome === "supported").toBe(cited === reference?.passage);
    }
  }
  expect(cases[rows[0].before! - 1].reference?.passage).toContain("camera kit for three days");
  expect(cases[rows[0].after! - 1].reference?.passage).toContain(
    "Audio kits can be borrowed for seven days",
  );
});
