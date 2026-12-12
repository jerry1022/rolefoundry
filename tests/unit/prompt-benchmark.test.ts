import { expect, it } from "vitest";
import {
  promptCases,
  scoredPrompts,
  scorePredictions,
} from "../../src/modules/learning/prompt-benchmark";
import { requirementMatchesCourseTopic } from "../../src/modules/learning/role-resources";

it("keeps the ticket exercise reproducible and separates accuracy from missed blockers", () => {
  expect(
    scoredPrompts.map(({ id, correct, wrong, missed }) => [id, correct, wrong, missed]),
  ).toEqual([
    ["A", 7, [4, 5, 9], [5]],
    ["B", 9, [5], [5]],
    ["C", 8, [4, 10], []],
  ]);
  expect(
    scorePredictions(
      promptCases
        .map(([, label]) => label)
        .join(", ")
        .toLowerCase(),
    ),
  ).toMatchObject({ correct: 10, wrong: [], missed: [] });
  expect(scorePredictions("OOOOOOOOOO")?.missed).toEqual([1, 5, 8]);
  expect(scorePredictions("B O F O B F O B F O")?.correct).toBe(10);
});
it.each(["", "BOF", "BOFOBFOBFOO", "BOFOBFOBF?", "B O F O B F O B F OO", "BOFOBFOBFO\nextra"])(
  "rejects invalid or incomplete predictions %s",
  (input) => {
    expect(scorePredictions(input)).toBeNull();
  },
);
it("only offers the workshop for explicit prompt design tasks", () => {
  const matches = (text: string) => requirementMatchesCourseTopic({ text }, "prompt-benchmark");
  expect(matches("Experience with LLMs, prompt engineering, and GenAI.")).toBe(true);
  expect(matches("Evaluate LLM prompts for customer support.")).toBe(true);
  expect(matches("熟悉提示詞設計")).toBe(true);
  expect(matches("プロンプトの改善")).toBe(true);
  expect(matches("Prompt replies to customer requests are expected.")).toBe(false);
  expect(matches("Build applications using LLMs and Python")).toBe(false);
});
