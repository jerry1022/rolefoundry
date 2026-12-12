import { it, expect } from "vitest";
import { letterPlaceholderCount, nextLetterPlaceholder } from "../../src/modules/outcomes/letter";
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

it("selects only the next known prompt in source order and wraps after the last", () => {
  const value = "🧪 [氏名]\narray[0] [Your name][姓名] [氏名]";
  const prompts = ["[氏名]", "[Your name]", "[姓名]", "[氏名]"];
  let offset = 0;
  for (const prompt of prompts) {
    const range = nextLetterPlaceholder(value, offset)!;
    expect(range.start).toBe(value.indexOf(prompt, offset));
    expect(value.slice(range.start, range.end)).toBe(prompt);
    expect(nextLetterPlaceholder(value, range.start + 1)).toEqual(range);
    offset = range.end;
  }
  expect(nextLetterPlaceholder(value, offset)).toEqual(nextLetterPlaceholder(value, 0));
  expect(nextLetterPlaceholder("No prompts [here].", 0)).toBeNull();
});
