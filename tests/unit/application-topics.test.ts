import { expect, test } from "vitest";
import {
  applicationTopics,
  mandatoryApplicationMentions,
  applicationDescriptionLines,
  applicationContext,
} from "../../src/modules/jobs/application-topics";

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

test("scans the complete source after the preview limit and preserves repeated lines and CRLF offsets", () => {
  const repeated = "応募締切は卒業予定日により異なる。";
  const text = [
    "  " + repeated,
    ...Array(25).fill("Company intro"),
    "📍 " + repeated,
    "See https://example.test/visa",
    "  每週到班三天，需具備英文能力。  ",
  ].join("\r\n");
  const lines = applicationDescriptionLines(text);
  expect(lines.map((line) => line.topics)).toEqual([
    ["deadlines", "studies"],
    ["deadlines", "studies"],
    ["schedule", "languages"],
  ]);
  expect(lines[1].index).toBe(text.lastIndexOf("📍"));
  for (const row of lines) {
    const { start, end } = applicationContext(row, null);
    expect(text.slice(start, end)).toBe(row.text);
  }
});

test("finds a late topic within one long line and never slices an emoji or a normalized source", () => {
  const text =
    "Start\n  https://example.test/visa Apply by Friday. " +
    "🎓".repeat(550) +
    " Work visa required. " +
    "📌".repeat(401);
  const [line] = applicationDescriptionLines(text);
  for (const [topic, term] of [
    ["deadlines", "Apply by Friday"],
    ["permit", "Work visa required"],
  ] as const) {
    const excerpt = applicationContext(line, topic);
    expect(excerpt.text).toContain(term);
    expect(text.slice(excerpt.start, excerpt.end)).toBe(excerpt.text);
    expect(excerpt.text).not.toMatch(/[\ud800-\udfff]/u);
    expect([...excerpt.text].length).toBeLessThanOrEqual(460);
  }
  const wide = "x ".repeat(255) + "Ｗｏｒｋ　ｖｉｓａ required.";
  expect(applicationContext(applicationDescriptionLines(wide)[0], "permit").text).toBe(wide);
});

test("filters mandatory conditions without shifting the posting links", () => {
  const text = "Fluent English and Mandarin for on-site shifts.";
  expect(
    mandatoryApplicationMentions([
      { text: "Japanese proficiency is a plus.", priority: "preferred" },
      { text: "Build a language model.", priority: "mandatory" },
      { text, priority: "mandatory" },
    ]),
  ).toEqual([{ index: 2, text, topics: ["schedule", "languages"] }]);
});
