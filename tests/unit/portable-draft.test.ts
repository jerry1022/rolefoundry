import { it, expect } from "vitest";
import {
  serializePortableDraft,
  parsePortableDraft,
  portableDraftMaxBytes,
} from "../../src/modules/outcomes/portable-draft";
const input = {
  title: "Authored draft",
  company: "Fictional",
  description: "Build an evaluated Python service and document failure cases.",
  locale: "ja" as const,
  resumeVersionId: crypto.randomUUID(),
};
it("round trips editable text while excluding private references and completion claims", () => {
  const letter = "  Authored letter\nwith exact whitespace.  ";
  const text = serializePortableDraft(
      { ...input, ownerId: "private", checked: ["source"], id: "private" } as typeof input,
      letter,
    ),
    draft = parsePortableDraft(text);
  expect(draft.target).toEqual({
    title: input.title,
    company: input.company,
    description: input.description,
    locale: "ja",
  });
  expect(draft.letter).toBe(letter);
  expect(text).not.toContain(input.resumeVersionId);
  expect(text).not.toMatch(/ownerId|checked|resumeVersionId/);
});
it("rejects unknown private identity fields, invalid versions, oversized text and malformed JSON", () => {
  const base = JSON.parse(serializePortableDraft(input, "Authored"));
  for (const value of [
    { ...base, ownerId: crypto.randomUUID() },
    { ...base, version: 2 },
    { ...base, target: { ...base.target, resumeVersionId: input.resumeVersionId } },
    { ...base, checked: ["source"] },
    { ...base, letter: "x".repeat(12001) },
    { ...base, letter: "invalid\u0000text" },
  ])
    expect(() => parsePortableDraft(JSON.stringify(value))).toThrow("Invalid private draft file");
  for (const text of ["not-json", "[1]", " ".repeat(portableDraftMaxBytes + 1)])
    expect(() => parsePortableDraft(text)).toThrow("Invalid private draft file");
});
