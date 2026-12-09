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
  return (
    "\uFEFF" + [headings, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n"
  );
}
