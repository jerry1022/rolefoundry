import { it, expect, vi } from "vitest";
import { safeAnalyticsEvent } from "../../src/lib/analytics-url";
import type { CompanyOpening } from "../../src/modules/jobs/company-directory";
import type { LearningCourse } from "../../src/modules/learning/model";
import {
  courseExamples,
  courseOpenings,
  guideJobQuery,
  courseGuideHref,
  courseSlug,
  guideLocales,
  loadGuides,
  shareGuide,
} from "../../src/modules/learning/course-guide";
import { studyInvitation } from "../../src/modules/learning/study-invite";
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
  const result = courseExamples(
    course,
    courseOpenings(course, [
      role("other", ["agents"], false),
      role("TEST  LTD", ["python"]),
      role("x", ["sql"]),
      first,
      role("y", ["agents"]),
    ]),
  );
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

it("keeps dated employer evidence independent of the source validation window", () => {
  const job = {
    id: crypto.randomUUID(),
    versionId: crypto.randomUUID(),
    company: "Example",
    required: [{ skill: "python", index: 0 }],
    recent: false,
    employerCheck: { status: "listed", checkedAt: "2026-12-18T18:00:00Z" },
  } as CompanyOpening;
  const { examples } = courseExamples(course, courseOpenings(course, [job]));
  expect(examples[0]).toMatchObject({ recent: false, employerCheck: job.employerCheck });
});

it("reveals every matching opening without duplicate sources or unrelated tags", () => {
  const openings = Array.from(
    { length: 19 },
    (_, i) =>
      ({
        id: crypto.randomUUID(),
        versionId: crypto.randomUUID(),
        company: "Company " + (i % 6),
        required: [
          { skill: "python", index: 1 },
          { skill: "sql", index: 2 },
        ],
        recent: true,
        location: i % 2 === 0 ? "Taipei, Taiwan" : "Tokyo",
        direct: { url: "https://example.com" },
      }) as CompanyOpening,
  );
  const rows = courseOpenings(course, [
    ...openings,
    openings[0],
    { ...openings[0], id: "unrelated", required: [{ skill: "other", index: 1 }] },
  ]);
  expect(rows).toHaveLength(19);
  expect(rows[0].required).toEqual([{ skill: "python", index: 1 }]);
  expect(rows[0]).not.toHaveProperty("direct");
  const preview = courseExamples(course, rows);
  expect(preview.examples).toHaveLength(4);
  expect(preview).toMatchObject({ jobs: 19, employers: 6 });
  const expanded = courseExamples(course, rows, {}, 8);
  expect(expanded.examples).toHaveLength(12);
  expect(expanded.examples.slice(0, 4)).toEqual(preview.examples);
  const all = courseExamples(course, rows, {}, 16);
  expect(new Set(all.examples.map((x) => x.id))).toEqual(new Set(openings.map((x) => x.id)));
  expect(courseExamples(course, rows, { location: "臺北" }).jobs).toBe(10);
  expect(courseExamples(course, rows, { location: "東京" }).jobs).toBe(9);
  expect(courseExamples(course, rows, { location: "Tok" }).jobs).toBe(9);
  expect(courseExamples(course, rows, { location: "," }).jobs).toBe(0);
});

it("keeps location, workplace, pay and the selected requirement aligned for practice and tracking", () => {
  const target = {
    id: crypto.randomUUID(),
    versionId: crypto.randomUUID(),
    company: "One",
    location: "US Only",
    workplace: "Remote",
    salaryDisclosed: true,
    recent: true,
    employerConfirmed: true,
    required: [
      { skill: "python", index: 2 },
      { skill: "agents", index: 5 },
    ],
  } as CompanyOpening;
  const rows = courseOpenings(course, [
    target,
    { ...target, id: "other", workplace: "Hybrid" },
    { ...target, id: "missing", location: null },
    { ...target, id: "private", salaryDisclosed: false },
    { ...target, id: "source-only", employerConfirmed: false },
  ]);
  const filter = {
    skill: "agents",
    location: " 美國 ",
    workplace: "Remote",
    salary: true,
    employerConfirmed: true,
  } as const;
  const result = courseExamples(course, rows, filter);
  expect(result.jobs).toBe(1);
  expect(result.examples[0].href).toMatch(/-5$/);
  expect(result.examples[0].practice).toContain("requirement=5");
  expect(result.examples[0].practice).toContain("skill=agents");
  expect(guideJobQuery(course, filter)).toMatchObject({
    requiredSkill: "agents",
    location: "美國",
    workplace: "Remote",
    salaryDisclosure: "stated",
    freshness: "employer-confirmed",
  });
  expect(guideJobQuery(course, {})).toBeNull();
  expect(guideJobQuery(course, { skill: "sql" })).toBeNull();
  expect(guideJobQuery(course, { ...filter, location: "x".repeat(201) })).toBeNull();
  expect(guideJobQuery({ ...course, skills: ["python"] }, {})).toMatchObject({
    requiredSkill: "python",
  });
  expect(courseExamples(course, rows, { ...filter, location: "UK" }).jobs).toBe(0);
});

it("limits study invitations to two or three matching public roles in pick order", () => {
  const origin = "https://example.com";
  const openings = courseOpenings(
    course,
    ["Osaka", "London", "Paris", "Taipei"].map(
      (company) =>
        ({
          id: crypto.randomUUID(),
          company,
          title: "Engineer",
          translatedTitle: "工程師",
          location: "hidden city",
          required: [
            { skill: "python", index: 3, en: "Python" },
            { skill: "sql", index: 0 },
          ],
          recent: true,
        }) as CompanyOpening,
    ),
  );
  const ids = [openings[2].id, openings[0].id];
  const args = {
    course: { ...course, title: "Course name" },
    openings,
    ids,
    origin,
    locale: "zh-TW" as const,
  };
  const text = studyInvitation(args)!;
  expect(text).toContain("Paris · 工程師 · Python\n• Osaka · 工程師 · Python");
  expect(text).not.toMatch(/London|Taipei|hidden city|SQL/);
  const links = text.split("\n").filter((l) => l.startsWith("https://"));
  expect(links).toHaveLength(3);
  expect(new URL(links[0]).searchParams.get("lang")).toBe("zh-TW");
  expect(new URL(links[0]).searchParams.get("jobs")).toBe(ids.join(","));
  expect(new URL(links[1]).pathname).toBe("/courses/jobs/test-guide/");
  expect(new URL(links[1]).hash).toBe("#exercise");
  expect(links[2]).toBe(
    course.url + "?utm_source=rolefoundry&utm_medium=referral&utm_campaign=course_study_invite",
  );
  for (const link of links.slice(0, 2)) {
    const recorded = safeAnalyticsEvent({ type: "pageview", url: link }, origin)?.url;
    expect(new URL(recorded!).search).toBe(
      "?utm_source=rolefoundry_share&utm_medium=referral&utm_campaign=course_study_invite",
    );
    expect(recorded).not.toContain("#");
  }
  expect(studyInvitation({ ...args, locale: "ja" })).toContain("/courses/jobs/test-guide/ja/");
  expect(studyInvitation({ ...args, ids: [...ids, openings[1].id] })).toContain("London");
  for (const selection of [
    [ids[0]],
    [ids[0], ids[0]],
    [...ids, crypto.randomUUID()],
    openings.map((o) => o.id),
  ])
    expect(studyInvitation({ ...args, ids: selection })).toBeNull();
  expect(studyInvitation({ ...args, course: { ...args.course, skills: ["sql"] } })).toBeNull();
  expect(
    studyInvitation({ ...args, course: { ...args.course, url: course.url + "?input=private" } }),
  ).toBeNull();
  expect(
    studyInvitation({ ...args, course: { ...args.course, availability: "retired" } }),
  ).toBeNull();
});

it("only attributes canonical reviewed course links and never passes role or learner data", () => {
  for (const campaign of [
    "role_learning",
    "role_comparison",
    "weekly_study",
    "course_practice",
    "course_picker",
  ] as const) {
    expect(catalogCourseHref(course, campaign)).toBe(
      course.url + "?utm_source=rolefoundry&utm_medium=referral&utm_campaign=" + campaign,
    );
  }
  for (const url of [
    "invalid",
    course.url + "?",
    course.url + "#",
    course.url + "?q=keep",
    course.url + "#lesson",
    course.url.replace("test-guide", "draft/../test-guide"),
    course.url.replace("test-guide", "test--guide"),
    course.url.replace("www.", "user@www."),
    course.url.replace(".ai/", ".ai.invalid/"),
  ]) {
    expect(catalogCourseHref({ ...course, url })).toBe(url);
  }
  for (const variant of [
    { availability: "retired" },
    { availability: "uncertain" },
    { source: { ...course.source, isDemo: true } },
  ] as const) {
    expect(catalogCourseHref({ ...course, ...variant })).toBe(course.url);
  }
});
