import { expect, it, vi } from "vitest";
import type { PublishedJob } from "../../src/modules/jobs/model";
import type { LearningCourse } from "../../src/modules/learning/model";
import type { CourseCatalog } from "../../src/modules/learning/ports";
import { roleCourses, roleSkillTopics } from "../../src/modules/learning/role-resources";

it("selects three distinct mandatory topics and pins their original requirement positions", () => {
  const requirements = [
    { priority: "preferred", skills: ["python"] },
    { priority: "mandatory", skills: ["rag", "evaluation"] },
    { priority: "mandatory", skills: ["rag", "agents", "monitoring"] },
  ] as PublishedJob["requirements"];
  expect(roleSkillTopics(requirements)).toEqual([
    { skill: "rag", requirementIndex: 1 },
    { skill: "evaluation", requirementIndex: 1 },
    { skill: "agents", requirementIndex: 2 },
  ]);
});

it("fetches the next skill page when the first has only ineligible courses", async () => {
  const course = (overrides: Partial<LearningCourse> = {}) =>
    ({
      id: crypto.randomUUID(),
      providerId: "deeplearning-ai",
      availability: "available",
      url: "https://www.deeplearning.ai/courses/authored-local-fixture/",
      skills: ["rag"],
      source: { isDemo: false },
      ...overrides,
    }) as LearningCourse;
  const result = course();
  const list = vi
    .fn<CourseCatalog["list"]>()
    .mockResolvedValueOnce({
      data: [
        course({ availability: "uncertain" }),
        course({ skills: ["python"] }),
        course({ url: "https://example.test/other-course" }),
      ],
      nextCursor: "second",
      revision: 1,
      dictionaryVersion: 1,
    })
    .mockResolvedValueOnce({ data: [result], nextCursor: null, revision: 1, dictionaryVersion: 1 });
  const signal = new AbortController().signal;
  expect(await roleCourses({ list }, "rag", signal)).toEqual([result]);
  expect(list).toHaveBeenNthCalledWith(2, { skill: "rag", cursor: "second" }, signal);
});
