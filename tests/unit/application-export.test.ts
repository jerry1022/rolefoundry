import { expect, it } from "vitest";
import { applicationPipelineCsv } from "../../src/modules/applications/export";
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
