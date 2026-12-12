import { expect, it } from "vitest";
import {
  compareResumeExamples,
  resumeExampleLines,
} from "../../src/modules/outcomes/resume-examples";
import type { SkillDictionary } from "../../src/modules/skills/model";

const dictionary: SkillDictionary = {
  version: 1,
  createdAt: "2026-12-04",
  skills: ["Python", "SQL"].map((name) => ({
    id: name.toLowerCase(),
    nameEn: name,
    nameZhTw: name,
    status: "active",
    description: "",
    redirectTo: null,
  })),
  aliases: [],
  relations: [],
  trackSkills: [],
};
const requirement = {
  text: "Analyze data in Python and SQL.",
  start: 0,
  end: 31,
  skillIds: ["python", "sql"],
  factIds: [],
  priority: "mandatory",
} as const;
const requirements = [{ ...requirement, skillIds: [...requirement.skillIds], factIds: [] }];

it("ranks canonical overlap and keeps source order for ties without creating confirmed evidence", () => {
  const text = "SQLで集計\r\nAnalysis for the team\n我使用Python\n我用Python和SQL\nSQLで集計  ";
  expect(resumeExampleLines(text)).toHaveLength(4);
  const [row] = compareResumeExamples(text, requirements, dictionary);
  expect(row.options.map(({ index, overlap }) => [index, overlap])).toEqual([
    [3, ["python", "sql"]],
    [0, ["sql"]],
    [2, ["python"]],
    [1, []],
  ]);
  expect(row.options[0].text).toBe("我用Python和SQL");
  expect(row.requirement.factIds).toEqual([]);
});
it("leaves manual pairing possible when a requirement has no matching terms", () => {
  const [row] = compareResumeExamples(
    "Python\nSQL",
    [{ ...requirements[0], skillIds: [] }],
    dictionary,
  );
  expect(row.options.map((item) => item.overlap)).toEqual([[], []]);
});
it("does not compare partial oversized input or blank lines", () => {
  for (const text of [
    "\n  ",
    "x".repeat(6001),
    Array.from({ length: 13 }, (_, i) => "SQL " + i).join("\n"),
  ])
    expect(compareResumeExamples(text, requirements, dictionary)).toEqual([]);
});
