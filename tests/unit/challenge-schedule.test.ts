import { expect, it } from "vitest";
import { challengeSchedule } from "../../src/modules/learning/challenge-schedule";
import { challenges } from "../../src/modules/learning/interview-challenges";
import { localDateInput } from "../../src/modules/applications/record-state";

it("rotates from the selected topic, preserving local time through leap day", () => {
  const rows = challengeSchedule(challenges[2], "2028-02-28T18:45", true);
  expect(rows?.map(({ item, dueAt }) => [item.slug, localDateInput(dueAt)])).toEqual([
    ["llm-latency", "2028-02-28T18:45"],
    ["rag-citations", "2028-02-29T18:45"],
    ["prompt-testing", "2028-03-01T18:45"],
  ]);
  expect(challengeSchedule(challenges[2], "2028-02-28T18:45", false)).toEqual(rows?.slice(0, 1));
});
it("rejects impossible times and plans that extend beyond the allowed year", () => {
  for (const date of ["", "invalid", "2027-02-29T12:00", "2028-03-01T25:00", "2100-12-30T21:00"]) {
    expect(challengeSchedule(challenges[0], date, true)).toBeNull();
  }
  expect(challengeSchedule(challenges[1], "2100-12-31T21:00", false)).toHaveLength(1);
});
