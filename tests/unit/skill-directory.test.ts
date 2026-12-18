import { it, expect } from "vitest";
import type { CompanyOpening } from "../../src/modules/jobs/company-directory";
import type { LearningCourse } from "../../src/modules/learning/model";
import { directoryMatches, skillDirectory } from "../../src/modules/learning/skill-directory";

function guide(slug: string, skills: string[]) {
  return {
    providerId: "deeplearning-ai",
    source: { isDemo: false },
    availability: "available",
    url: "https://www.deeplearning.ai/courses/" + slug + "/",
    title: slug,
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
