import { expect, it } from "vitest";
import type { PublishedJob } from "../../src/modules/jobs/model";
import {
  preparationApplicationId,
  preparationFromJob,
  preparationFromSelectedRequirements,
  preparationJobId,
  preparationTrackerTarget,
} from "../../src/modules/outcomes/job-draft";
const job = {
  id: "d33989ee-65e0-4da3-b1d3-0b016008d6af",
  version: 2,
  title: "Original role",
  company: "Authored fixture",
  summary: "Independent public summary.",
  requirements: [
    { priority: "preferred", text: "Explore retrieval evaluation." },
    { priority: "mandatory", text: "Use Python to build APIs.\nExplain your own contribution." },
  ],
  responsibilities: ["Build a documented experiment."],
  location: "Taipei",
  workplace: null,
  level: "Intern",
  salary: null,
  conditions: { education: null, experienceYears: null, workAuthorization: null },
  sources: [{ url: "https://jobs.test.invalid/original" }],
} as unknown as PublishedJob;
it("admits only one public job UUID without a conflicting private-record link", () => {
  expect(preparationJobId(`?job=${job.id.toUpperCase()}`)).toBe(job.id);
  for (const search of [
    "",
    "?job=invalid",
    `?job=${job.id}&job=${job.id}`,
    `?job=${job.id}&record=private`,
    `?job=${job.id}&application=${job.id}`,
  ])
    expect(preparationJobId(search)).toBeNull();
});
it("admits a single external application UUID and rejects other target modes", () => {
  expect(preparationApplicationId(`?application=${job.id.toUpperCase()}`)).toBe(job.id);
  for (const search of [
    "",
    "?application=invalid",
    `?application=${job.id}&application=${job.id}`,
    `?application=${job.id}&record=${job.id}`,
    `?application=${job.id}&job=${job.id}`,
    `?application=${job.id}&other=${"x".repeat(4096)}`,
  ])
    expect(preparationApplicationId(search)).toBeNull();
});
it("links a catalog application only when both IDs identify a single target", () => {
  const query = `?job=${job.id}&fromApplication=${job.id.toUpperCase()}`;
  expect(preparationTrackerTarget(query)).toEqual({ id: job.id, jobId: job.id });
  expect(preparationJobId(query)).toBe(job.id);
  for (const search of [
    `?fromApplication=${job.id}`,
    `?job=${job.id}&fromApplication=invalid`,
    `${query}&fromApplication=${job.id}`,
    `${query}&application=${job.id}`,
    `${query}&record=${job.id}`,
  ])
    expect(preparationTrackerTarget(search)).toBeNull();
});
it("preserves public source facts and priorities without carrying resume or prior packet state", () => {
  const result = preparationFromJob(job, "ja")!;
  expect(result).toMatchObject({
    title: job.title,
    company: job.company,
    resumeVersionId: null,
    locale: "ja",
  });
  expect(result.description.startsWith("Mandatory: " + job.requirements[1].text)).toBe(true);
  expect(result.description).toContain("Preferred: " + job.requirements[0].text);
  expect(result.description).toContain("Work authorization: Not supplied by the source");
  expect(result.description).toContain("Workplace: Not supplied by the source");
  expect(result.description).toContain(`RoleFoundry reference: /roles/${job.id}/ (version 2)`);
  expect(result.description).toContain("Original source: https://jobs.test.invalid/original");
  expect(job.requirements[0].priority).toBe("preferred");
  expect(Object.keys(result).sort()).toEqual([
    "company",
    "description",
    "locale",
    "resumeVersionId",
    "title",
  ]);
});
it("refuses overlong public text instead of silently dropping requirements", () => {
  const oversized = {
    ...job,
    summary: "s".repeat(3000),
    requirements: Array.from({ length: 20 }, (_, i) => ({
      ...job.requirements[0],
      text: `${i}:` + "x".repeat(995),
    })),
  };
  expect(preparationFromJob(oversized, "en")).toBeNull();
  expect(preparationFromSelectedRequirements(oversized, "en", [])).toBeNull();
  expect(preparationFromSelectedRequirements(oversized, "en", [99])).toBeNull();
  expect(preparationFromSelectedRequirements(oversized, "en", [0, -1])).toBeNull();
  expect(
    preparationFromSelectedRequirements(
      oversized,
      "en",
      Array.from({ length: 20 }, (_, i) => i),
    ),
  ).toBeNull();
  const selected = preparationFromSelectedRequirements(oversized, "ja", [19, 0])!;
  expect(selected.locale).toBe("ja");
  expect(selected.description).toContain("Scope: selected published requirements");
  expect(selected.description).toContain(oversized.requirements[19].text);
  expect(selected.description).toContain(oversized.requirements[0].text);
  expect(selected.description).not.toContain("Preferred: 1:");
  expect(selected.description).not.toContain(oversized.summary);
  expect(selected.description).toContain("Location: Taipei");
  expect(selected.description).toContain("Original source: https://jobs.test.invalid/original");
});
