import { expect, test } from "vitest";
import { applicationTopics } from "../../src/modules/jobs/application-topics";

test("keeps distinct application checks without deciding which dates apply", () => {
  expect(
    applicationTopics(
      "Cohort deadlines (JST) for international students without a Japan work permit.",
    ),
  ).toEqual(["deadlines", "studies", "permit"]);
  expect(
    applicationTopics("Work fluently in English and Mandarin, orally and in writing."),
  ).toEqual(["languages"]);
  expect(applicationTopics("At most 24 months of professional full-time technology work.")).toEqual(
    ["cap"],
  );
  expect(
    applicationTopics("Commit to three days (24 hours) per week for at least six months."),
  ).toEqual(["schedule"]);
  expect(applicationTopics("Current enrollment and expected graduation in 2028.")).toEqual([
    "studies",
  ]);
  expect(applicationTopics("Visa support is conditional.")).toEqual(["permit"]);
});

test("recognizes localized requirements including full-width figures", () => {
  expect(applicationTopics("應徵期限依畢業年度而異。需具備英文能力，每週到班三天。")).toEqual([
    "deadlines",
    "studies",
    "schedule",
    "languages",
  ]);
  expect(
    applicationTopics("応募締切は卒業予定日により異なる。就労ビザと日本語能力を確認。"),
  ).toEqual(["deadlines", "studies", "permit", "languages"]);
  expect(applicationTopics("実務経験２年以内、週３日出社")).toEqual(["schedule", "cap"]);
});

test.each([
  "Highly proficient in at least one programming language, such as Python or Rust.",
  "Build an assistant for Japanese students and multilingual large language models.",
  "Experience working with distributed systems and meeting tight deadlines.",
  "Experience implementing authentication and authorization for the Visa API.",
  "Final onsite interview",
  "Read https://example.test/visa/english and review the program.",
  "At least two years of experience in software development.",
])("does not infer a special application rule from %s", (text) => {
  expect(applicationTopics(text)).toEqual([]);
});
