import type { CareerPathId } from "../jobs/specializations";
import { roleLabs } from "./role-labs";

type Notes = { intro: string; extension: string; study: string };

// Keep notebook code entirely independent of translated prose, private input and URLs.
export function roleNotebook(id: CareerPathId, notes: Notes) {
  const { csv, analysis, check } = roleLabs[id];
  function markdown(id: string, source: string) {
    return { cell_type: "markdown", id, metadata: {}, source };
  }
  function code(id: string, source: string) {
    return { cell_type: "code", id, metadata: {}, source, outputs: [], execution_count: null };
  }
  return (
    JSON.stringify(
      {
        nbformat: 4,
        nbformat_minor: 5,
        metadata: {
          kernelspec: { name: "python3", display_name: "Python 3", language: "python" },
          language_info: { name: "python" },
        },
        cells: [
          markdown("brief", notes.intro),
          code(
            "sample",
            [
              "import csv",
              "from io import StringIO",
              "",
              "sample = " + JSON.stringify(csv),
              "rows = list(csv.DictReader(StringIO(sample)))",
              'print(*rows, sep="\\n")',
            ].join("\n"),
          ),
          code("baseline", analysis),
          code("checks", check),
          markdown("task", notes.extension),
          code("experiment", ""),
          markdown("reflect", notes.study),
        ],
      },
      null,
      2,
    ) + "\n"
  );
}
