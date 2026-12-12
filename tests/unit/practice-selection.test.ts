import { describe, expect, it } from "vitest";
import { fitPracticeSession } from "../../src/modules/learning/practice-selection";

const course = (id: string, minutes: number, ...skills: string[]) => ({
  id,
  skills,
  practice: { minutes },
});
const must = (...skills: string[]) => ({ skills, priority: "mandatory" });
const requirements = [
  must("python", "sql"),
  must("sql", "agents"),
  must(),
  must("rag"),
  { skills: ["design"], priority: "preferred" },
];

describe("shortlist practice sessions", () => {
  it("compares combinations instead of always picking the longest skill list first", () => {
    const result = fitPracticeSession(
      requirements,
      [
        course("large", 55, "python", "sql", "agents"),
        course("a", 30, "python", "sql"),
        course("b", 30, "agents", "rag"),
        course("optional", 5, "design"),
      ],
      60,
    );
    expect(result).toMatchObject({
      minutes: 60,
      steps: [
        {
          course: { id: "a" },
          targets: [
            { index: 0, skill: "python" },
            { index: 0, skill: "sql" },
          ],
        },
        {
          course: { id: "b" },
          targets: [
            { index: 1, skill: "agents" },
            { index: 3, skill: "rag" },
          ],
        },
      ],
      matched: 4,
      required: 4,
      untagged: [2],
      later: [],
      outside: [],
    });
  });
  it("favors shorter sessions and separates time limits from absent tags", () => {
    const list = [
      course("first", 30, "python"),
      course("second", 15, "python"),
      course("sql", 25, "sql"),
    ];
    const result = fitPracticeSession(requirements, list, 30);
    expect(result).toMatchObject({
      minutes: 15,
      steps: [{ course: { id: "second" } }],
      matched: 1,
      required: 4,
      later: [{ skill: "sql", index: 0 }],
      outside: [{ skill: "agents" }, { skill: "rag" }],
    });
    expect(fitPracticeSession(requirements, list, 10)).toMatchObject({
      steps: [],
      shortest: 15,
      minutes: 0,
    });
  });
  it("counts each tag once, keeps stable ties and avoids unnecessary exercises", () => {
    const list = [
      course("a", 15, "python"),
      course("b", 15, "sql"),
      course("c", 30, "python", "sql"),
      course("d", 30, "sql", "python"),
    ];
    expect(fitPracticeSession(requirements, list, 60).steps.map((s) => s.course.id)).toEqual(["c"]);
    const both = fitPracticeSession(requirements, [list[2], course("e", 30, "sql", "agents")], 60);
    expect(both.steps.map((s) => s.targets.map((t) => t.skill))).toEqual([
      ["python", "sql"],
      ["agents"],
    ]);
  });
  it("keeps untagged requirements visible and ignores preferred-only matches", () => {
    expect(
      fitPracticeSession([must(), requirements[4]], [course("optional", 15, "design")], 60),
    ).toMatchObject({ required: 0, shortest: null, untagged: [0], steps: [] });
  });
});
