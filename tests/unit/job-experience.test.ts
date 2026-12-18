import { expect, it } from "vitest";
import {
  experienceYears,
  experienceFloor,
  experienceReferences,
} from "../../src/modules/jobs/experience";
import { publishedJobSchema } from "../../src/modules/jobs/model";
import { exampleOpening } from "../support/example-opening";

it.each([
  [["7+ years in ML, including at least 2 years in technical leadership"], 7],
  [["5+ years building systems", "1+ year of agent experience"], 5],
  [["7/8+ years in ML, with at least 2+ years as a lead"], 7],
  [["5-10 years of relevant experience"], 5],
  [["2–4 years managing projects"], 2],
  [["BS/MS/Ph.D. or equivalent plus 3 years experience"], 3],
  [["Engineering background. 6+ years with cloud systems."], 6],
  [["2+ years of experience or a PhD"], null],
  [["Master’s or Ph.D. in a related field and/or 5+ years of experience"], null],
  [["Bachelor's and 7 years in IT OR 11 years in IT services"], null],
  [["2+ years with Python", "7 years preferred"], 2],
  [["Up to 2 years of experience"], null],
  [["Must be 18 years of age"], null],
  [["Updated in the past 5 years"], null],
  [["2.5 years in sales"], null],
  [["1 to 2 years required"], 1],
  [["0–2 years of experience"], 0],
  [["No prior experience necessary"], null],
] as const)("reads mandatory experience bounds in %j", (lines, expected) => {
  expect(experienceYears(lines)).toBe(expected);
});

it("corrects a legacy minimum without changing missing values, other overrides or the stored posting", () => {
  const original = exampleOpening();
  const row = original.requirements[0];
  const old = {
    ...original,
    conditions: { ...original.conditions, experienceYears: 2 },
    requirements: [
      { ...row, text: "2 years leading people" },
      { ...row, text: "10 years in finance", priority: "preferred" as const },
      { ...row, text: "7+ years working on ML platforms" },
    ],
  };
  expect(experienceReferences(old.requirements)).toEqual([0, 2]);
  const projected = publishedJobSchema.parse(old);
  expect(projected.conditions.experienceYears).toBe(7);
  expect(publishedJobSchema.parse(projected)).toEqual(projected);
  expect(old.conditions.experienceYears).toBe(2);
  for (const value of [null, 4, 10])
    expect(experienceFloor({ ...old, conditions: { experienceYears: value } })).toBe(value);
});
