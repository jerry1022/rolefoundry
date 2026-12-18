import { safeAnalyticsEvent } from "../../src/lib/analytics-url";
import { it, expect } from "vitest";
import type { CompanyOpening } from "../../src/modules/jobs/company-directory";
import type { LearningCourse } from "../../src/modules/learning/model";
import {
  directoryJobHref,
  directorySkillHref,
  readDirectorySkill,
  directoryProjectHref,
  projectChoices,
  readDirectoryTarget,
  directoryMatches,
  directoryOptions,
  directoryPracticeHref,
  skillDirectory,
} from "../../src/modules/learning/skill-directory";

function guide(slug: string, skills: string[]) {
  return {
    id: crypto.randomUUID(),
    versionId: crypto.randomUUID(),
    providerId: "deeplearning-ai",
    source: { isDemo: false },
    availability: "available",
    url: "https://www.deeplearning.ai/courses/" + slug + "/",
    title: slug,
    difficulty: "Beginner",
    practice: { minutes: 15 },
    skills,
  } as LearningCourse;
}
const guides = new Map([
  ["python", guide("python", ["python"])],
  ["agents", guide("agents", ["agents", "rag"])],
  ["bad", guide("bad?input=private", ["agents"])],
]);
function role(company: string, skills: string[], employerConfirmed = false) {
  return {
    company,
    title: "Engineer",
    recent: true,
    employerConfirmed,
    id: crypto.randomUUID(),
    versionId: crypto.randomUUID(),
    required: skills.map((skill, i) => ({ skill, index: i + 2 })),
  } as CompanyOpening;
}
const one = role("First", ["python", "rag", "agents", "rag", "unrelated"], true);
const two = role("Second", ["agents"]);
const directory = skillDirectory(guides, {
  checkedAt: 1,
  partial: true,
  openings: [
    one,
    one,
    two,
    role(" First ", ["python"]),
    role("FIRST", ["python"]),
    { ...role("Old", ["python"]), recent: false },
    role("Other", ["unrelated"]),
  ],
});
const all = { company: "", skill: "", confirmed: false };

it("counts distinct jobs and employers, prioritizing wider demand over one large employer", () => {
  const result = directoryMatches(directory, all);
  expect(result).toMatchObject({ roles: 4, employers: 2 });
  expect(directory.partial).toBe(true);
  expect(result.courses.map((row) => [row.course.slug, row.roles, row.employers])).toEqual([
    ["agents", 2, 2],
    ["python", 3, 1],
  ]);
  expect(result.courses[0].counts).toEqual([
    ["agents", 2],
    ["rag", 1],
  ]);
  expect(directory.companies).toEqual([
    ["first", "First"],
    ["second", "Second"],
  ]);
  expect(JSON.stringify(directory)).not.toMatch(/unrelated|Old|private/);
});

it("intersects the selected skill, employer and validation status before picking a published example", () => {
  const confirmed = directoryMatches(directory, { ...all, skill: "agents", confirmed: true });
  expect(confirmed).toMatchObject({
    roles: 1,
    employers: 1,
    courses: [
      { counts: [["agents", 1]], example: { role: { id: one.id }, requirement: { index: 4 } } },
    ],
  });
  expect(directoryMatches(directory, { ...all, company: "second", confirmed: true })).toEqual({
    courses: [],
    roles: 0,
    employers: 0,
  });
  expect(directoryMatches(directory, { ...all, company: "first", skill: "agents" }).roles).toBe(1);
  expect(directoryMatches(directory, { ...all, skill: "unrelated" }).roles).toBe(0);
});

it("filters the target picker by required skill and excludes unmatched jobs from practice", () => {
  const filter = { ...all, company: "first", skill: "agents", job: one.id };
  expect(directoryOptions(directory, filter).map((role) => role.id)).toEqual([one.id]);
  expect(directoryMatches(directory, { ...filter, job: two.id }).roles).toBe(0);
  const { courses } = directoryMatches(directory, { ...all, job: two.id });
  expect(courses).toHaveLength(1);
  expect(courses[0].example.role.id).toBe(two.id);
  expect(courses[0].counts).toEqual([["agents", 1]]);
  const href = new URL(
    directoryPracticeHref(courses[0].course, courses[0].example, "zh-TW"),
    "https://example.com",
  );
  expect(href.hash).toBe("#course-zh-TW");
  expect(Object.fromEntries(href.searchParams)).toEqual({
    job: two.id,
    version: two.versionId,
    course: guides.get("agents")!.id,
    courseVersion: guides.get("agents")!.versionId,
    requirement: "2",
    skill: "agents",
  });
});

it("pins a lesson only for its matching course and selected skill", () => {
  const slug = "agent-memory-building-memory-aware-agents";
  const model = skillDirectory(new Map([[slug, guide(slug, ["agents", "rag"])]]), {
    checkedAt: 1,
    partial: false,
    openings: [one],
  });
  function plan(skill: string) {
    const { course, example } = directoryMatches(model, { ...all, skill, job: one.id }).courses[0];
    return directoryPracticeHref(course, example, "ja");
  }
  expect(plan("agents")).toContain("&skill=agents&lesson=agent-tool-memory#course-ja");
  expect(plan("rag")).not.toContain("lesson=");
  expect(plan("rag")).toContain("requirement=3&");
});

it("shares just the job version in the fragment and drops it before analytics", () => {
  const origin = "https://example.com";
  const link = new URL(directoryJobHref("ja", one, true), origin);
  expect(link.pathname).toBe("/courses/by-skill/ja/");
  expect(readDirectoryTarget(link.hash, directory.roles)).toBe(one.id);
  expect(safeAnalyticsEvent({ type: "pageview", url: link.href }, origin)?.url).toBe(
    origin +
      "/courses/by-skill/ja/?utm_source=rolefoundry_share&utm_medium=referral&utm_campaign=role_courses",
  );
  expect(directoryJobHref("en", one)).toBe("/courses/by-skill/" + link.hash);
  expect(readDirectoryTarget(link.hash, [])).toBe("missing");
  expect(readDirectoryTarget(link.hash.replace(one.id, two.id), directory.roles)).toBe("missing");
  for (const param of ["job", "version", "notes"])
    expect(readDirectoryTarget(link.hash + "&" + param + "=private", directory.roles)).toBe(
      "missing",
    );
  expect(readDirectoryTarget("#job=unknown&version=none", directory.roles)).toBe("missing");
  expect(readDirectoryTarget("#main", directory.roles)).toBeNull();
});

it("ranks projects by distinct matched tags then time, with a separate budget and course level", () => {
  const { courses } = directoryMatches(directory, { ...all, job: one.id });
  const multi = courses.find((row) => row.counts.length === 2)!;
  const simple = courses.find((row) => row.counts.length === 1)!;
  const middle = {
    ...multi,
    course: { ...multi.course, minutes: 25, difficulty: "Intermediate" as const },
  };
  const short = { ...simple, course: { ...simple.course, minutes: 10 } };
  const long = { ...middle, course: { ...middle.course, minutes: 30 } };
  const rows = [long, short, middle];
  expect(projectChoices(rows, 30, "").choices).toEqual([middle, long, short]);
  expect(projectChoices(rows, 25, "Intermediate").choices).toEqual([middle]);
  expect(projectChoices(rows, 20, "Intermediate")).toEqual({ choices: [], shortest: 25 });
  expect(projectChoices(rows, 25, "Advanced")).toEqual({ choices: [], shortest: null });
  expect(rows).toEqual([long, short, middle]);
});

it("uses the published course project instead of overriding it with a lesson-specific exercise", () => {
  const slug = "agent-memory-building-memory-aware-agents";
  const model = skillDirectory(new Map([[slug, guide(slug, ["agents"])]]), {
    checkedAt: 1,
    partial: false,
    openings: [one],
  });
  const row = directoryMatches(model, all).courses[0];
  expect(directoryPracticeHref(row.course, row.example, "ja")).toContain(
    "lesson=agent-tool-memory",
  );
  const link = directoryProjectHref(row, "ja");
  expect(link).toContain("requirement=4&course=" + row.course.id);
  expect(link).toContain("&skill=agents#course-ja");
  expect(link).not.toContain("lesson=");
});

it("shares only one published skill as a fragment and omits it from analytics", () => {
  const origin = "https://example.com";
  const link = new URL(directorySkillHref("zh-TW", "python"), origin);
  expect(link.pathname).toBe("/courses/by-skill/zh-tw/");
  expect(link.hash).toBe("#skill=python");
  expect(readDirectorySkill(link.hash, directory.skills)).toBe("python");
  expect(safeAnalyticsEvent({ type: "pageview", url: link.href }, origin)?.url).toBe(
    origin +
      link.pathname +
      "?utm_source=rolefoundry_share&utm_medium=referral&utm_campaign=skill_courses",
  );
  expect(readDirectorySkill(link.hash, [])).toBeNull();
  for (const id of ["", "unknown", "python&skill=rag", "python&job=" + one.id, "python#secret"])
    expect(readDirectorySkill("#skill=" + id, directory.skills)).toBeNull();
  expect(readDirectorySkill("#job=" + one.id, directory.skills)).toBeUndefined();
});
