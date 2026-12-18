import { expect, it } from "vitest";
import { originalTrace, fixedTrace } from "../../src/modules/learning/python-retries";
import { preparationQuestions } from "../../src/modules/learning/preparation-questions";
import { challengeSchedule } from "../../src/modules/learning/challenge-schedule";
import { pythonChallenge } from "../../src/modules/learning/interview-challenges";
import { relatedChallenge } from "../../src/modules/learning/related-challenge";

it("keeps a stored zero even when replayed with a new value", () => {
  expect(originalTrace.map((row) => row.total)).toEqual([0, 4, 13]);
  expect(fixedTrace.map((row) => row.total)).toEqual([0, 4, 4]);
  expect(fixedTrace[0].B).toBeUndefined();
  expect(fixedTrace[2]).toEqual({ A: 0, B: 4, total: 4 });
});

it("prefers a mandatory Python line, deduplicates it and keeps the source offset local", () => {
  const questions = preparationQuestions(
    [
      { text: "Python and SQL", priority: "preferred" },
      { text: "熟悉Python3.12與RAG private-label", priority: "mandatory" },
      { text: "Python scripting", priority: null },
    ],
    "zh-TW",
  );
  expect(questions.map((m) => m.topic)).toEqual(["python-retries", "conflict", "reconcile"]);
  expect(questions[0]).toMatchObject({
    term: "Python3.12",
    index: 1,
    start: 2,
    href: "/courses/challenges/python-retries/zh-tw/",
    course: { path: "/courses/ai-python-for-beginners" },
  });
  expect(
    preparationQuestions([{ text: "IPython, Pythonista or invalid_python", priority: null }], "en"),
  ).toEqual([]);
  expect(relatedChallenge("Pythonの経験")).toBe(pythonChallenge);
  expect(relatedChallenge("scripting", ["python"])).toBe(pythonChallenge);
});

it("schedules three rounds for a Python group", () => {
  expect(
    challengeSchedule(pythonChallenge, "2028-02-28T18:45", true)?.map(({ item }) => item.slug),
  ).toEqual(["python-retries", "rag-citations", "prompt-testing"]);
});
