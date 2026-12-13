import { it, expect } from "vitest";
import { careerPathIds } from "../../src/modules/jobs/specializations";
import { roleLabCsv } from "../../src/modules/learning/role-labs";
import { roleNotebook } from "../../src/modules/learning/role-notebook";

it.each(careerPathIds)(
  "keeps the %s notebook and CSV identical, with no code from UI strings",
  (id) => {
    const csv = roleLabCsv(id);
    const [header, ...records] = csv
      .trimEnd()
      .split("\r\n")
      .map((line) => line.split(","));
    expect(records.length).toBeGreaterThan(1);
    for (const row of [header, ...records]) {
      expect(row).toHaveLength(header.length);
      for (const cell of row) expect(cell).toMatch(/^[a-zA-Z0-9_][a-zA-Z0-9_.]*$/);
    }
    const marker = "中文 日本語 'user-marker'\n";
    const doc = JSON.parse(roleNotebook(id, { intro: marker, extension: marker, study: marker }));
    expect(doc.nbformat).toBe(4);
    expect(new Set(doc.cells.map((c: { id: string }) => c.id)).size).toBe(doc.cells.length);
    const blocks = doc.cells.filter((c: { cell_type: string }) => c.cell_type === "code");
    expect(blocks).toHaveLength(4);
    for (const cell of blocks) {
      expect(cell.execution_count).toBeNull();
      expect(cell.outputs).toEqual([]);
      expect(cell.source).not.toMatch(
        /user-marker|https?:|__import__|\b(?:eval|exec|open|input)\s*\(/,
      );
    }
    expect(blocks[0].source).toContain(JSON.stringify(csv.trimEnd().replaceAll("\r\n", "\n")));
    expect(blocks[2].source).toContain("assert ");
    expect(blocks[3].source).toBe("");
  },
);
