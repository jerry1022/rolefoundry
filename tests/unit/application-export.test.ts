import { expect, it } from "vitest";
import {
  applicationPipelineCsv,
  savedOpeningTrackerCsv,
} from "../../src/modules/applications/export";
import { parseCsv } from "../../src/modules/ingestion/csv";

it("exports protected spreadsheet text, the next open follow-up, and no private record fields", () => {
  const createdAt = "2026-12-05T08:00:00+08:00";
  const row = {
    title: '="Formula, title"',
    company: 'Example "AI"',
    stage: "Interview" as const,
    cycle: 2,
    createdAt,
    note: "Private notes excluded",
    workSampleUrl: "https://example.com/private-link",
    followUps: [
      { id: "first", title: "Completed", completed: true, dueAt: createdAt, createdAt },
      {
        id: "later",
        title: "Later",
        completed: false,
        dueAt: "2026-12-10T12:00:00+08:00",
        createdAt,
      },
      {
        id: "next",
        title: "  ＋Next",
        completed: false,
        dueAt: "2026-12-06T12:00:00+08:00",
        createdAt,
      },
    ],
  };
  const headings = ["Role", "Company", "Stage", "Cycle", "Added", "Next", "Due"];
  const csv = applicationPipelineCsv([row], headings, () => "面試");
  expect(parseCsv(csv.slice(1))).toEqual([
    headings,
    [
      `'${row.title}`,
      row.company,
      "面試",
      "2",
      "2026-12-05T00:00:00.000Z",
      "'  ＋Next",
      "2026-12-06T04:00:00.000Z",
    ],
  ]);
  expect(csv).not.toContain(row.note);
  expect(csv).not.toContain(row.workSampleUrl);
});

it("exports only the saved role labels, empty progress fields and public pages under the site root", () => {
  const row = {
    id: crypto.randomUUID(),
    title: '＠AI, "職缺"',
    company: "  =1+2",
    versionId: crypto.randomUUID(),
    note: "Private activity",
    stage: "Applied",
  };
  const csv = savedOpeningTrackerCsv(
    [row],
    ["職稱", "公司", "階段", "日期", "履歷", "下一步", "跟進", "職缺", "準備"],
    "https://example.org/sub/?secret=private#discard",
  );
  expect(csv.startsWith("\uFEFF")).toBe(true);
  expect(parseCsv(csv.slice(1))[1]).toEqual([
    "'" + row.title,
    "'" + row.company,
    "",
    "",
    "",
    "",
    "",
    "https://example.org/sub/roles/" + row.id + "/",
    "https://example.org/sub/prepare/?job=" + row.id,
  ]);
  expect(csv).not.toContain(row.versionId);
  expect(csv).not.toMatch(/Applied|activity|private|secret|discard/);
});

it("exports only explicitly supplied browser progress for each saved role", () => {
  const rows = ["first", "second"].map((id) => ({
    id,
    title: "Data engineer",
    company: "Example",
  }));
  const csv = savedOpeningTrackerCsv(
    rows,
    ["職稱", "公司", "階段", "日期", "履歷", "下一步", "跟進", "職缺", "準備"],
    "https://example.org/",
    new Map([["second", { stage: "面試中", applied: "2026-02-02", followUp: "2026-02-08" }]]),
  );
  const data = parseCsv(csv.slice(1));
  expect(data[1].slice(2, 7)).toEqual(["", "", "", "", ""]);
  expect(data[2].slice(2, 7)).toEqual(["面試中", "2026-02-02", "", "", "2026-02-08"]);
});
