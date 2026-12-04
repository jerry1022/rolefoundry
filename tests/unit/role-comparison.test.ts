import { it, expect } from "vitest";
import { comparisonIds } from "../../src/modules/jobs/comparison";
it("admits only two or three distinct bounded public role IDs, preserving user order", () => {
  const ids = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
  expect(comparisonIds(ids.join(","))).toEqual(ids);
  expect(comparisonIds(ids.slice(0, 2).join(",").toUpperCase())).toEqual(ids.slice(0, 2));
  for (const value of [
    undefined,
    [],
    ids,
    "",
    ids[0],
    `${ids[0]},${ids[0]}`,
    `${ids[0]},${ids[0].toUpperCase()}`,
    ids.join(",") + "," + crypto.randomUUID(),
    "<script>,bad",
    ",".repeat(111),
  ])
    expect(comparisonIds(value)).toBeNull();
});
