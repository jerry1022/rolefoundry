import { expect, it } from "vitest";
import {
  letterLimit,
  letterMention,
  letterPercentages,
  letterText,
  repeatedLetterLines,
} from "../../src/modules/outcomes/letter-review";

it("locates the exact target as displayed, including literal punctuation, CJK and emoji", () => {
  const value = letterText("🧩\r\n我想應徵A+B (AI)的 C++  工程師。");
  for (const [target, source] of [
    ["a+b (AI)", "A+B (AI)"],
    ["C++ 工程師", "C++  工程師"],
  ]) {
    const range = letterMention(value, target)!;
    expect(value.slice(range.start, range.end)).toBe(source);
  }
  expect(letterMention("training for OpenAI", "AI")).toBeNull();
  expect(letterMention("Anything", "")).toBeNull();
  expect(letterMention("team 42", "team 4")).toBeNull();
});

it("selects later copies of a nonblank line without changing spacing or offsets", () => {
  const value = letterText("📍\r\n  開発  AI\r\n\r\n開発 AI \r   \r開発 AI");
  const rows = repeatedLetterLines(value);
  expect(rows.map((r) => [r.original, r.line, value.slice(r.start, r.end)])).toEqual([
    [2, 4, "開発 AI "],
    [2, 6, "開発 AI"],
  ]);
});

it("compares whole percentage figures only with completed non-contact facts", () => {
  const rows = letterPercentages("⚡短縮１２．５％、5%, -33%, 40%, 50%, 60%, +12.5%, 12.5%", [
    { kind: "experience", state: "completed", text: "Reduced latency by 12.5 %." },
    { kind: "project", state: "completed", text: "Another 12.5% and 33%." },
    { kind: "contact", state: "completed", text: "40%" },
    { kind: "project", state: "learning", text: "50%" },
    { kind: "experience", state: "in-progress", text: "60%" },
  ]);
  expect(rows.map((row) => row.text)).toEqual([
    "１２．５％",
    "5%",
    "-33%",
    "40%",
    "50%",
    "60%",
    "+12.5%",
    "12.5%",
  ]);
  expect(rows.filter((row) => row.source).map((row) => row.source)).toEqual(
    Array(2).fill("Reduced latency by 12.5 %."),
  );
  expect(letterPercentages("30% gain", [])[0].source).toBeUndefined();
});

it("counts browser UTF-16 units without selecting half of a surrogate pair", () => {
  const value = letterText("a\r\nb🧪d");
  expect(letterLimit(value, "")).toBeNull();
  for (const raw of ["0", "3.2", "-1", "1e3", "1000000"])
    expect(letterLimit(value, raw)).toEqual({ invalid: true });
  expect(letterLimit(value, "４")).toMatchObject({ remaining: -2, excess: { start: 3, end: 6 } });
  expect(letterLimit(value, "6")).toMatchObject({ remaining: 0, excess: null });
  expect(letterLimit(value, "7")).toMatchObject({ remaining: 1, excess: null });
});
