import { it, expect } from "vitest";
import {
  unknownStartingActivity,
  startingSuggestions,
  hasWorkExample,
} from "../../src/modules/outcomes/starting-actions";
import { selectDailyActions } from "../../src/modules/outcomes/daily";
const empty = {
  applications: false,
  preparation: false,
  learning: false,
  workExample: false,
  interview: false,
};
it("offers concrete steps only for known absence", () => {
  expect(startingSuggestions(unknownStartingActivity())).toEqual([]);
  expect(startingSuggestions(empty).map((a) => a.kind)).toEqual([
    "target",
    "work-example",
    "interview",
  ]);
  expect(startingSuggestions({ ...empty, applications: null }).map((a) => a.kind)).toEqual([
    "work-example",
    "interview",
  ]);
  expect(
    startingSuggestions({ ...unknownStartingActivity(), workExample: false }).map((a) => a.kind),
  ).toEqual(["work-example"]);
});
it("recognizes a chosen target from any retained target activity", () => {
  for (const source of ["applications", "preparation", "learning"] as const)
    expect(
      startingSuggestions({ ...unknownStartingActivity(), [source]: true }).some(
        (a) => a.kind === "target",
      ),
    ).toBe(false);
  expect(
    startingSuggestions({
      applications: true,
      preparation: null,
      learning: null,
      workExample: true,
      interview: true,
    }),
  ).toEqual([]);
});
it("distinguishes a reusable work example from a quiz result or empty claim", () => {
  expect(
    hasWorkExample([
      { source: "scenario", context: "Scored a multiple-choice scenario", url: null },
    ]),
  ).toBe(false);
  expect(hasWorkExample([{ source: "self-report", context: "  ", url: null }])).toBe(false);
  expect(hasWorkExample([{ source: "portfolio-reference", context: "", url: null }])).toBe(false);
  for (const source of ["self-report", "resume-claim"])
    expect(
      hasWorkExample([
        { source, context: "Built an internal retrieval tool and measured its errors", url: null },
      ]),
    ).toBe(true);
  expect(
    hasWorkExample([
      { source: "portfolio-reference", context: "", url: "https://example.com/project" },
    ]),
  ).toBe(true);
});
it("fits the chosen time budget without exceeding three actions", () => {
  const actions = startingSuggestions(empty);
  expect(selectDailyActions(actions, 30).map((a) => a.kind)).toEqual([
    "target",
    "work-example",
    "interview",
  ]);
  expect(selectDailyActions(actions, 15).map((a) => a.kind)).toEqual(["target", "work-example"]);
  expect(selectDailyActions(actions, 0)).toEqual([]);
});
it("keeps existing work ahead of starter hints and respects activity variety", () => {
  const starter = startingSuggestions(empty);
  const existing = [
    { key: "followup", category: "followup", minutes: 10, priority: 0, order: 0 },
    { key: "feedback", category: "feedback", minutes: 15, priority: 10, order: 0 },
  ];
  expect(selectDailyActions([...existing, ...starter], 30).map((a) => a.key)).toEqual([
    "followup",
    "feedback",
    "start:target",
  ]);
  const practice = {
    key: "saved-practice",
    category: "practice",
    minutes: 15,
    priority: 40,
    order: 0,
  };
  expect(selectDailyActions([practice, ...starter], 30).map((a) => a.key)).toEqual([
    "saved-practice",
    "start:target",
    "start:work-example",
  ]);
});
