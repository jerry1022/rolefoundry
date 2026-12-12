import { expect, it } from "vitest";
import { browserRoleLimit, parseBrowserRoles } from "../../src/components/jobs/browser-roles";

const job = {
  id: "00000000-0000-4000-8000-000000000001",
  versionId: "00000000-0000-4000-8000-000000000002",
  title: "Engineer",
  company: "Fixture",
};
it("keeps only bounded lists of public role references with distinct identifiers", () => {
  expect(parseBrowserRoles(JSON.stringify([job]))).toEqual([job]);
  const extra = Array.from({ length: browserRoleLimit + 1 }, () => ({
    ...job,
    id: crypto.randomUUID(),
  }));
  expect(parseBrowserRoles(JSON.stringify(extra))).toEqual([]);
  expect(parseBrowserRoles(JSON.stringify([job, job]))).toEqual([]);
  for (const row of [
    { ...job, url: "https://example.invalid" },
    { ...job, title: " " },
    { ...job, id: "not a role" },
    { ...job, company: "x".repeat(201) },
    { ...job, versionId: null },
  ]) {
    expect(parseBrowserRoles(JSON.stringify([row]))).toEqual([]);
  }
  for (const invalid of [null, "", "[", "{}".repeat(21000)])
    expect(parseBrowserRoles(invalid)).toEqual([]);
});
