import { expect, it } from "vitest";
import {
  comparisonDeadlinePlan,
  planComparisonWeek,
} from "../../src/modules/learning/comparison-week";
import {
  applicationStudyHref,
  readApplicationStudyFocus,
} from "../../src/modules/learning/role-study-link";
import type { LearningCourse } from "../../src/modules/learning/model";

const longCourse = {
  id: "shared",
  versionId: "shared-published",
  url: "https://www.deeplearning.ai/courses/example-course",
  officialMinutes: 45,
  editorialMinutes: null,
} as LearningCourse;
const shortCourse = {
  id: "short",
  versionId: "short-published",
  url: "https://www.deeplearning.ai/courses/example-short-course",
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
      practiceOnlyHref: "/rag",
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

it("plans a verified chapter inside the time budget and keeps the named requirement match", () => {
  const course = {
    ...longCourse,
    url: "https://www.deeplearning.ai/courses/advanced-retrieval-for-ai",
  };
  const plan = planComparisonWeek(
    [{ ...topics[0], course, courseTopic: "advanced-retrieval" }],
    30,
  );
  expect(plan[0]).toMatchObject({
    lesson: { title: "Cross-encoder re-ranking", minutes: 6 },
    studyMinutes: 6,
    practiceMinutes: 24,
    practiceHref:
      "/rag?course=shared&courseVersion=shared-published&topic=advanced-retrieval&lesson=reranking",
  });
});

it("leaves time to practice Python and SQL after the verified lessons", () => {
  const plan = planComparisonWeek(
    [
      {
        ...topics[1],
        course: {
          ...longCourse,
          url: "https://www.deeplearning.ai/courses/ai-python-for-beginners",
          officialMinutes: 690,
        },
      },
      {
        ...topics[2],
        course: {
          ...shortCourse,
          url: "https://www.deeplearning.ai/courses/building-your-own-database-agent",
          officialMinutes: 68,
        },
      },
    ],
    60,
  );
  expect(plan).toMatchObject([
    {
      lesson: { title: "Using files in Python", minutes: 5 },
      studyMinutes: 5,
      practiceMinutes: 25,
    },
    {
      lesson: { title: "Connecting to a SQL Database", minutes: 10 },
      studyMinutes: 10,
      practiceMinutes: 20,
    },
  ]);
});

it("chooses a fitting verified lesson over a shorter whole course", () => {
  const chapterCourse = {
    ...longCourse,
    id: "python-foundation",
    url: "https://www.deeplearning.ai/courses/ai-python-for-beginners",
    officialMinutes: 690,
  };
  const plan = planComparisonWeek(
    [
      {
        ...topics[1],
        courses: [shortCourse, chapterCourse],
        coverage: { required: 3, total: 3 },
      },
    ],
    30,
  );
  expect(plan[0]).toMatchObject({
    course: chapterCourse,
    coverage: { required: 3, total: 3 },
    studyMinutes: 5,
    practiceMinutes: 25,
    practiceHref:
      "/python?course=python-foundation&courseVersion=shared-published&skill=python&lesson=python-file-handling",
  });
});

it("prioritizes one mapped interview skill and keeps the original order when it is unavailable", () => {
  expect(planComparisonWeek(topics, 30, "sql").map((step) => step.skill)).toEqual(["sql"]);
  expect(planComparisonWeek(topics, 90, "sql").map((step) => step.skill)).toEqual([
    "sql",
    "rag",
    "python",
  ]);
  expect(planComparisonWeek(topics, 30, "agents")).toEqual(planComparisonWeek(topics, 30));
});

it("uses a study hint only for the selected application, with one valid skill", () => {
  const url = new URL(applicationStudyHref("app", "rag"), "https://rolefoundry.test");
  expect(readApplicationStudyFocus("app", url.search, url.hash)).toEqual({ skill: "rag" });
  expect(readApplicationStudyFocus("other", url.search, url.hash)).toBeNull();
  expect(readApplicationStudyFocus("app", url.search, "#application-work-sample")).toBeNull();
  url.searchParams.set("studySkill", "Quoted private answer");
  expect(readApplicationStudyFocus("app", url.search, url.hash)?.skill).toBeUndefined();
  url.searchParams.append("studySkill", "rag");
  expect(readApplicationStudyFocus("app", url.search, url.hash)?.skill).toBeUndefined();
});

it("recommends a rehearsal that fits the deadline without changing weekly budget options", () => {
  const now = Date.parse("2026-12-08T12:00:00Z");
  const suggestion = (minutes: number) =>
    comparisonDeadlinePlan(new Date(now + minutes * 60_000).toISOString(), now);
  expect(suggestion(-1)).toBeNull();
  expect(suggestion(4)).toEqual({ kind: "imminent" });
  expect(suggestion(5)).toEqual({ kind: "rehearsal", minutes: 5 });
  expect(suggestion(10)).toEqual({ kind: "rehearsal", minutes: 10 });
  expect(suggestion(29)).toEqual({ kind: "rehearsal", minutes: 10 });
  expect(suggestion(30)).toEqual({ kind: "weekly", budget: 30 });
  expect(suggestion(24 * 60 + 1)).toEqual({ kind: "weekly", budget: 60 });
  expect(suggestion(72 * 60 + 1)).toEqual({ kind: "weekly", budget: 90 });
});
