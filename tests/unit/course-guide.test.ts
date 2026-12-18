import { it, expect, vi } from "vitest";
import { safeAnalyticsEvent } from "../../src/lib/analytics-url";
import type { CompanyOpening } from "../../src/modules/jobs/company-directory";
import type { LearningCourse } from "../../src/modules/learning/model";
import {
  courseExamples,
  courseGuideHref,
  courseSlug,
  guideLocales,
  loadGuides,
  shareGuide,
} from "../../src/modules/learning/course-guide";
import { catalogCourseHref } from "../../src/modules/learning/course-referral";

const course = {
  id: crypto.randomUUID(),
  versionId: crypto.randomUUID(),
  providerId: "deeplearning-ai",
  source: { isDemo: false },
  url: "https://www.deeplearning.ai/specializations/test-guide/",
  availability: "available",
  translations: { ja: { summary: "講座" } },
  skills: ["agents", "python"],
} as LearningCourse;

it("only links public reviewed provider paths and published language variants", () => {
  expect(guideLocales(course)).toEqual(["en", "ja"]);
  expect(courseGuideHref(course, "ja")).toBe("/courses/jobs/test-guide/ja/");
  expect(courseGuideHref(course, "zh-TW")).toBe("/courses/jobs/test-guide/");
  for (const url of [
    course.url + "?q=draft",
    course.url + "#notes",
    course.url + "extra",
    course.url.replace(".ai/", ".ai.invalid/"),
    course.url.replace("test-guide", "test--guide"),
  ]) {
    expect(courseSlug({ ...course, url })).toBeNull();
  }
  expect(courseSlug({ ...course, source: { ...course.source, isDemo: true } })).toBeNull();
  expect(courseSlug({ ...course, availability: "uncertain" })).toBeNull();
  expect(courseSlug({ ...course, availability: "retired" })).toBeNull();
});

it("keeps the public campaign separate from provider referrals and strips private fields", () => {
  const origin = "https://example.com";
  const link = shareGuide(origin, "test-guide", "ja");
  expect(link).toBe(
    origin +
      "/courses/jobs/test-guide/ja/?utm_source=rolefoundry_share&utm_medium=referral&utm_campaign=course_jobs",
  );
  expect(
    safeAnalyticsEvent({ type: "pageview", url: link + "&input=secret#draft" }, origin)?.url,
  ).toBe(link);
  expect(catalogCourseHref(course, "course_jobs")).toBe(
    course.url + "?utm_source=rolefoundry&utm_medium=referral&utm_campaign=course_jobs",
  );
});

it("rejects inconsistent and looping scans and omits ambiguous slugs", async () => {
  const page = { revision: 1, dictionaryVersion: 1, data: [course], nextCursor: "after" };
  const list = vi
    .fn()
    .mockResolvedValueOnce(page)
    .mockResolvedValueOnce({
      ...page,
      nextCursor: null,
      data: [
        { ...course, url: course.url.replace("specializations", "courses"), versionId: "another" },
      ],
    });
  expect((await loadGuides({ list })).size).toBe(0);
  expect(list).toHaveBeenLastCalledWith({ cursor: "after" });
  for (const next of [
    page,
    { ...page, revision: 2, nextCursor: null },
    { ...page, dictionaryVersion: 2, nextCursor: null },
  ]) {
    await expect(
      loadGuides({ list: vi.fn().mockResolvedValueOnce(page).mockResolvedValueOnce(next) }),
    ).rejects.toThrow("Incomplete");
  }
});

it("ranks mandatory overlaps with one example per employer and pins both versions in practice links", () => {
  const role = (company: string, skills: string[], recent = true) =>
    ({
      company,
      id: crypto.randomUUID(),
      versionId: crypto.randomUUID(),
      recent,
      required: skills.map((skill, i) => ({ skill, index: i + 2 })),
    }) as CompanyOpening;
  const first = role("Test Ltd", ["sql", "python", "agents"]);
  const result = courseExamples(course, [
    role("other", ["agents"], false),
    role("TEST  LTD", ["python"]),
    role("x", ["sql"]),
    first,
    role("y", ["agents"]),
  ]);
  expect(result).toMatchObject({ jobs: 4, employers: 3 });
  expect(result.examples.map((x) => x.company)).toEqual(["Test Ltd", "y", "other"]);
  expect(result.examples[0].href).toBe(
    "/roles/" + first.id + "/#requirement-" + first.versionId + "-3",
  );
  expect(
    Object.fromEntries(new URL(result.examples[0].practice, "https://example.org").searchParams),
  ).toMatchObject({
    course: course.id,
    courseVersion: course.versionId,
    job: first.id,
    version: first.versionId,
    skill: "python",
    requirement: "3",
  });
});

it("describes a matching lesson only when the practice URL selects it", () => {
  const python = { ...course, url: "https://www.deeplearning.ai/courses/ai-python-for-beginners" };
  const job = {
    company: "Test",
    id: crypto.randomUUID(),
    versionId: crypto.randomUUID(),
    required: [{ skill: "python", index: 0 }],
    recent: true,
  } as CompanyOpening;
  const example = courseExamples(python, [job]).examples[0];
  expect(example.lesson).toMatchObject({ title: "Using files in Python", minutes: 5 });
  expect(example.practice).toContain("lesson=python-file-handling");
  const other = courseExamples(course, [job]).examples[0];
  expect(other.lesson).toBeUndefined();
  expect(other.practice).not.toContain("lesson=");
});
