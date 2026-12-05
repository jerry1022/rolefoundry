import { expect, it } from "vitest";
import { planComparisonWeek } from "../../src/modules/learning/comparison-week";
import type { LearningCourse } from "../../src/modules/learning/model";

const longCourse = {
  id: "shared",
  versionId: "shared-published",
  officialMinutes: 45,
  editorialMinutes: null,
} as LearningCourse;
const shortCourse = {
  id: "short",
  versionId: "short-published",
  officialMinutes: null,
  editorialMinutes: 10,
} as LearningCourse;
const topics = [
  { skill: "rag", label: "RAG", practiceHref: "/rag", course: longCourse },
  { skill: "python", label: "Python", practiceHref: "/python", course: longCourse },
  { skill: "sql", label: "SQL", practiceHref: "/sql", course: shortCourse },
];

it("uses a small budget on the highest coverage skill with matched study and practice", () => {
  expect(planComparisonWeek(topics, 30)).toEqual([
    {
      ...topics[0],
      practiceHref: "/rag?course=shared&courseVersion=shared-published&skill=rag",
      studyMinutes: 15,
      practiceMinutes: 15,
      partialCourse: true,
    },
  ]);
});

it("counts the same course once and preserves the total practice budget", () => {
  const plan = planComparisonWeek(topics, 90);
  expect(
    plan.map(({ studyMinutes, practiceMinutes, partialCourse }) => [
      studyMinutes,
      practiceMinutes,
      partialCourse,
    ]),
  ).toEqual([
    [15, 15, true],
    [0, 30, false],
    [10, 20, false],
  ]);
  expect(planComparisonWeek([], 60)).toEqual([]);
});
