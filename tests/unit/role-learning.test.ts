import { expect, it, vi } from "vitest";
import type { PublishedJob } from "../../src/modules/jobs/model";
import type { LearningCourse } from "../../src/modules/learning/model";
import type { CourseCatalog } from "../../src/modules/learning/ports";
import {
  courseMatchesRequirement,
  loadRequirementCourses,
  requirementCourseMatches,
  roleCourses,
  roleSkillTopics,
} from "../../src/modules/learning/role-resources";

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

it("matches direct course topics only to mandatory requirement text and official reviewed courses", async () => {
  const requirements = [
    { priority: "preferred", text: "Familiarity with vLLM" },
    { priority: "mandatory", text: "PyTorchLightning and Python" },
    { priority: "mandatory", text: "Operate multimodal data pipelines" },
    { priority: "mandatory", text: "Build models in ＰｙＴｏｒｃｈ" },
    { priority: "mandatory", text: "Maintain ETL for reporting" },
  ] as PublishedJob["requirements"];
  const matches = requirementCourseMatches(requirements);
  expect(matches.map(({ topic, requirementIndex }) => [topic.key, requirementIndex])).toEqual([
    ["multimodal-pipelines", 2],
    ["pytorch", 3],
    ["data-engineering", 4],
  ]);
  const resource = {
    providerId: "deeplearning-ai",
    availability: "available",
    url: "https://www.deeplearning.ai/specializations/pytorch-for-deep-learning-professional-certificate/",
    source: { isDemo: false },
  } as LearningCourse;
  const demo = { ...resource, source: { ...resource.source, isDemo: true } };
  const otherCourse = { ...resource, url: "https://www.deeplearning.ai/courses/unrelated" };
  const list = vi.fn<CourseCatalog["list"]>().mockResolvedValue({
    data: [demo, otherCourse, resource],
    nextCursor: null,
    revision: 1,
    dictionaryVersion: 1,
  });
  const signal = new AbortController().signal;
  expect(await loadRequirementCourses({ list }, matches, signal)).toEqual([
    { key: "multimodal-pipelines", requirementIndex: 2, course: undefined },
    { key: "pytorch", requirementIndex: 3, course: resource },
    { key: "data-engineering", requirementIndex: 4, course: undefined },
  ]);
  expect(courseMatchesRequirement(resource, requirements[3], "pytorch")).toBe(true);
  expect(courseMatchesRequirement(resource, requirements[2], "pytorch")).toBe(false);
  expect(courseMatchesRequirement(demo, requirements[3], "pytorch")).toBe(false);
});
