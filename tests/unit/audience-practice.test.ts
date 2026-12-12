import { expect, it } from "vitest";
import { additionalFigures } from "../../src/modules/interview/audience-practice";

it("compares literal figures across full-width digits, signs and percentages", () => {
  expect(additionalFigures("８０件、−３.５％、1,000件", "80件 -3.5% 1,000 cases")).toEqual([]);
  expect(additionalFigures("80件、3.5%、1,000件", "8 → 80% · -3.5% · 1000 · 8")).toEqual([
    "8",
    "80%",
    "-3.5%",
    "1000",
  ]);
});
it("keeps repeated figures and completely qualitative answers out of the reminder", () => {
  expect(additionalFigures("20 cases", "20 cases out of 20")).toEqual([]);
  expect(additionalFigures("", "I noticed a simpler handoff.")).toEqual([]);
  expect(additionalFigures("12", "120 and 20 and ２０")).toEqual(["120", "20"]);
});
