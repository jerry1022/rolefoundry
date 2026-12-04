import { it, expect } from "vitest";
import { letterPlaceholderCount } from "../../src/modules/outcomes/letter";
it("finds known template prompts across languages without confusing code or ordinary brackets", () => {
  expect(letterPlaceholderCount("Dear team, [Your name] / [姓名] / [氏名]")).toBe(3);
  expect(letterPlaceholderCount("[Your name] and [Your name]")).toBe(2);
  expect(
    letterPlaceholderCount("I implemented array[0] and documented [an example]. My name is Jerry."),
  ).toBe(0);
  expect(letterPlaceholderCount("[Add a truthful, specific example relevant to this role.]")).toBe(
    1,
  );
});
