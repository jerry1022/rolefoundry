import { it, expect } from "vitest";
import { careerPathIds, type CareerPathId } from "../../src/modules/jobs/specializations";
import { labTrial } from "../../src/modules/learning/lab-trials";

const cases = {
  "ai-llm-applications": [
    [3, 2],
    [4, 3],
    [4, 2],
  ],
  "machine-learning": [
    [1, 1],
    [0, 1],
    [1, 0],
  ],
  "data-analytics-science": [
    [50, 100 / 3],
    [60, 100 / 3],
    [60, 200 / 3],
  ],
  "data-engineering": [
    [3, 8],
    [3, 8],
    [3, 13],
  ],
  "mlops-platform": [
    [90, 360],
    [75, 60],
    [105, 360],
  ],
  "computer-vision-edge": [
    [1, 0],
    [0, 2],
    [2, 0],
  ],
  "ai-product-consulting": [
    [0, 14],
    [12, 2],
    [24, -10],
  ],
  "ai-automation-operations": [
    [2, 2],
    [3, 1],
    [1, 3],
  ],
  "ai-research": [
    [3, 4 / 3],
    [4, 2.5],
    [4, -0.75],
  ],
  "ai-design-content": [
    [1, 1],
    [0, 1],
    [1, 0],
  ],
} satisfies Record<CareerPathId, [[number, number], [number, number], [number, number]]>;

it.each(careerPathIds)(
  "calculates the two independent %s changes without altering the baseline",
  (id) => {
    const expected = cases[id];
    const order = ["original", "first", "second"] as const;
    for (const i of [0, 2, 1, 2, 0]) {
      const result = labTrial(id, order[i]);
      expect(result[0]).toBeCloseTo(expected[i][0], 8);
      expect(result[1]).toBeCloseTo(expected[i][1], 8);
    }
  },
);
