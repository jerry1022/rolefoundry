import type { Application } from "./model";
import { nextOpenFollowUp } from "./record-state";

type ApplicationExportRow = Pick<
  Application,
  "title" | "company" | "stage" | "cycle" | "createdAt" | "followUps"
>;

function csvCell(value: string) {
  // Quotation protects row structure. Prefix formula-like text before a spreadsheet opens it.
  const text = /^[\t\r\n]|^\s*[=+\-@＝＋－＠]/u.test(value) ? `'${value}` : value;
  return `"${text.replaceAll('"', '""')}"`;
}

export function applicationPipelineCsv(
  applications: ApplicationExportRow[],
  headings: string[],
  translateStage: (stage: Application["stage"]) => string,
) {
  const rows = applications.map((application) => {
    const next = nextOpenFollowUp(application.followUps);
    return [
      application.title,
      application.company,
      translateStage(application.stage),
      String(application.cycle),
      new Date(application.createdAt).toISOString(),
      next?.title ?? "",
      next ? new Date(next.dueAt).toISOString() : "",
    ];
  });
  return spreadsheetCsv(headings, rows);
}

/** Use the saved snapshot for labels and public links for rechecking the latest opening. */
export function savedOpeningTrackerCsv(
  roles: readonly { id: string; title: string; company: string }[],
  headings: [string, string, string, string, string, string, string, string, string],
  site: string,
  progress?: ReadonlyMap<string, { stage: string; applied?: string; followUp?: string }>,
) {
  const rows = roles.map(({ id, title, company }) => [
    title,
    company,
    progress?.get(id)?.stage ?? "",
    progress?.get(id)?.applied ?? "",
    "", // resume version
    "", // next step
    progress?.get(id)?.followUp ?? "",
    new URL(`roles/${encodeURIComponent(id)}/`, site).href,
    new URL(`prepare/?job=${encodeURIComponent(id)}`, site).href,
  ]);
  return spreadsheetCsv(headings, rows);
}

function spreadsheetCsv(headings: string[], rows: string[][]) {
  return (
    "\uFEFF" + [headings, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n"
  );
}
