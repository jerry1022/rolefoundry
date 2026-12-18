import { exampleOpening } from "../support/example-opening";
import { expect, it, vi } from "vitest";
import {
  browserRoleLimit,
  parseBrowserRoles,
  browserDay,
  weekAfter,
  dueBrowserRoles,
  setBrowserProgress,
  keepBrowserRole,
  forgetBrowserRole,
} from "../../src/components/jobs/browser-roles";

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

it("validates optional guest progress separately from public job fields", () => {
  const progress = { stage: "Interview", applied: "2028-02-29", followUp: "2028-03-01" };
  expect(parseBrowserRoles(JSON.stringify([{ ...job, progress }]))[0].progress).toEqual(progress);
  for (const bad of [
    { ...progress, stage: "recruiter" },
    { ...progress, stage: "Closed" },
    { ...progress, stage: "Saved" },
    { ...progress, applied: "2027-02-29" },
    { ...progress, followUp: "2028-02-28" },
    { ...progress, followUp: "2028-03-01T00:00:00Z" },
    { ...progress, note: "sensitive" },
  ])
    expect(parseBrowserRoles(JSON.stringify([{ ...job, progress: bad }]))).toEqual([]);
});

it("orders overdue applications before today's follow-ups using local days", () => {
  const today = browserDay(new Date(2028, 1, 29, 23, 45));
  expect(today).toBe("2028-02-29");
  expect(weekAfter("2027-12-30")).toBe("2028-01-06");
  expect(weekAfter(today)).toBe("2028-03-07");
  const applied = (followUp: string) => ({
    ...job,
    id: crypto.randomUUID(),
    progress: { stage: "Applied" as const, followUp },
  });
  const rows = [job, applied(today), applied("2028-03-01"), applied("2028-02-28")];
  expect(dueBrowserRoles(rows, today)).toEqual([rows[3], rows[1]]);
  expect(rows[0]).toBe(job);
});

it("keeps progress when a public version changes and rejects stale edits from another tab", () => {
  let data = JSON.stringify([job]);
  vi.stubGlobal("window", {
    localStorage: {
      getItem: () => data,
      setItem: (_: string, value: string) => {
        data = value;
      },
      removeItem: () => {
        data = "[]";
      },
    },
    dispatchEvent: vi.fn(),
  });
  try {
    expect(setBrowserProgress(job, { stage: "Interview" })).toBe(true);
    expect(setBrowserProgress(job, { stage: "Closed" })).toBe(false);
    const updated = { ...job, versionId: crypto.randomUUID() };
    expect(keepBrowserRole(exampleOpening(updated))).toBe(true);
    const row = parseBrowserRoles(data)[0];
    expect(row.progress).toEqual({ stage: "Interview" });
    expect(row.versionId).toBe(updated.versionId);
    expect(setBrowserProgress(row)).toBe(true);
    expect(parseBrowserRoles(data)[0]).not.toHaveProperty("progress");
    expect(forgetBrowserRole(job.id)).toBe(true);
    expect(setBrowserProgress(job, { stage: "Applied" })).toBe(false);
    expect(parseBrowserRoles(data)).toEqual([]);
  } finally {
    vi.unstubAllGlobals();
  }
});
