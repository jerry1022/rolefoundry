import { it, expect } from "vitest";
import { courseFiltersFromSearch } from "../../src/modules/learning/course-links";
it("admits bounded public course filters without including a JD, resume, plan or tracking data", () => {
  expect(
    courseFiltersFromSearch("?skill=rag&difficulty=Beginner&job=private&description=private"),
  ).toEqual({ skill: "rag", difficulty: "Beginner" });
  expect(courseFiltersFromSearch("")).toEqual({});
  for (const query of [
    "?skill=rag&skill=python",
    "?difficulty=Expert",
    "?skill=%3Cscript%3E",
    "?skill=",
    "?skill=" + "a".repeat(65),
  ])
    expect(courseFiltersFromSearch(query)).toBeNull();
});
