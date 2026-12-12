import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import {
  acceptanceCases,
  compareDraftRules,
  originalDraftRule,
} from "../../src/modules/learning/feature-validation";

it("flags the exact boundary and permission mistakes in the baseline", () => {
  expect(compareDraftRules(originalDraftRule)).toMatchObject({
    baselinePassed: 4,
    passed: 4,
    misses: ["C", "D"],
    regressions: [],
  });
  expect(compareDraftRules({ permission: true, approved: false, threshold: 80 })).toMatchObject({
    passed: 5,
    misses: ["E"],
    regressions: ["E"],
  });
});

it("only accepts a rule that checks both conditions and includes the exact boundary", () => {
  for (let threshold = 0; threshold <= 100; threshold++)
    for (const permission of [false, true])
      for (const approved of [false, true]) {
        const rule = { permission, approved, threshold };
        expect(compareDraftRules(rule).passed === 6).toBe(
          threshold === 80 && permission && approved,
        );
      }
});

it("keeps the expected outcomes identical in the offline and browser exercises", () => {
  const source = readFileSync("public/resources/rolefoundry-acceptance-tests.py", "utf8");
  const bool = (yes: boolean) => (yes ? "True" : "False");
  for (const { id, permission, approved, score, expected } of acceptanceCases) {
    expect(source).toContain(
      `("${id}", ${bool(permission)}, ${bool(approved)}, ${score}, ${expected ? "DRAFT" : "REVIEW"})`,
    );
  }
});
