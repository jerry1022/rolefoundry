import { it, expect } from "vitest";
import {
  courseFiltersFromSearch,
  courseJobLocationFromSearch,
  skillCoursesHref,
} from "../../src/modules/learning/course-links";

it("prefills one published location for job links without passing it to the course catalog", () => {
  const url = new URL(skillCoursesHref("rag", " 東京 "), "https://rolefoundry.test");
  expect(courseJobLocationFromSearch(url.search)).toBe("東京");
  expect(courseFiltersFromSearch(url.search)).toEqual({ skill: "rag" });
  for (const location of [
    null,
    "Remote",
    "Tokyo; Singapore",
    "Taipei / Tokyo",
    "Tokyo or Kyoto",
    "a".repeat(201),
  ])
    expect(skillCoursesHref("rag", location)).toBe("/courses/?skill=rag");
  expect(courseJobLocationFromSearch("?jobLocation=Tokyo&jobLocation=Taipei")).toBeUndefined();
  expect(courseJobLocationFromSearch("?jobLocation=Tokyo%01")).toBeUndefined();
});
it("admits bounded public course filters without including a JD, resume, plan or tracking data", () => {
  expect(
    courseFiltersFromSearch(
      "?skill=rag&difficulty=Beginner&time=practice-30&job=private&description=private",
    ),
  ).toEqual({ skill: "rag", difficulty: "Beginner", time: "practice-30" });
  expect(courseFiltersFromSearch("")).toEqual({});
  for (const query of [
    "?skill=rag&skill=python",
    "?difficulty=Expert",
    "?time=practice-30&time=course-120",
    "?time=course-0",
    "?skill=%3Cscript%3E",
    "?skill=",
    "?skill=" + "a".repeat(65),
  ])
    expect(courseFiltersFromSearch(query)).toBeNull();
});
it("normalizes shareable keyword searches and rejects duplicate, unsafe or oversized text", () => {
  expect(
    courseFiltersFromSearch(
      "?q=%20%EF%BC%B2%EF%BC%A1%EF%BC%A7%20%20%E6%AA%A2%E7%B4%A2%20&skill=rag",
    ),
  ).toEqual({ q: "rag 檢索", skill: "rag" });
  expect(courseFiltersFromSearch("?q=")).toEqual({ q: "" });
  for (const query of ["?q=a&q=b", "?q=" + "a".repeat(201), "?q=a%01b", "?q=" + "ﬃ".repeat(100)])
    expect(courseFiltersFromSearch(query)).toBeNull();
});
