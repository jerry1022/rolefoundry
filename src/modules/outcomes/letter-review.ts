import type { ResumeFact } from "../resume/model";

export type LetterRange = { start: number; end: number };
type Fact = Pick<ResumeFact, "kind" | "state" | "text">;

// Match the displayed textarea's UTF-16 offsets. Do not normalize the source
// before computing a range, including when a portable file used CRLF.
export function letterText(value: string) {
  return value.replace(/\r\n?/g, "\n");
}

export function letterMention(value: string, target: string): LetterRange | null {
  const label = target.trim();
  if (!label) return null;
  const escaped = label.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  const left = /^[a-z0-9]/i.test(label) ? "(?<![a-z0-9])" : "";
  const right = /[a-z0-9]$/i.test(label) ? "(?![a-z0-9])" : "";
  const match = new RegExp(left + escaped + right, "iu").exec(value);
  return match ? { start: match.index, end: match.index + match[0].length } : null;
}

export function repeatedLetterLines(value: string) {
  const first = new Map<string, number>();
  const repeats = [];
  let start = 0;
  for (const [index, line] of value.split("\n").entries()) {
    const key = line.trim().replace(/\s+/g, " ");
    if (key) {
      const original = first.get(key);
      if (original !== undefined)
        repeats.push({ original, line: index + 1, start, end: start + line.length });
      else first.set(key, index + 1);
    }
    start += line.length + 1;
  }
  return repeats;
}

function percentages(value: string) {
  const pattern =
    /(?<![0-9０-９.,．，+\-＋－−])[+\-＋－−]?[0-9０-９]+(?:[.,．，][0-9０-９]+)?[ \t\u00a0\u202f　]*[%％]/gu;
  return Array.from(value.matchAll(pattern), (match) => ({
    text: match[0],
    start: match.index,
    end: match.index + match[0].length,
    key: match[0].normalize("NFKC").replace(/\s/g, "").replace("−", "-"),
  }));
}

// The same percentage can refer to unrelated achievements. Return the source
// for human comparison only, with no automatic rewrite or verification badge.
export function letterPercentages(value: string, facts: readonly Fact[]) {
  const claims = percentages(value);
  if (!claims.length) return [];
  const sources = new Map<string, string>();
  for (const fact of facts) {
    if (fact.kind === "contact" || fact.state !== "completed") continue;
    for (const { key } of percentages(fact.text)) {
      if (!sources.has(key)) sources.set(key, fact.text);
    }
  }
  let line = 1,
    cursor = 0;
  return claims.map(({ key, ...range }) => {
    while (cursor < range.start) {
      if (value[cursor] === "\n") line++;
      cursor++;
    }
    return { ...range, line, source: sources.get(key) };
  });
}

export function letterLimit(value: string, raw: string) {
  if (!raw.trim()) return null;
  const input = raw.trim().normalize("NFKC");
  if (!/^[0-9]{1,6}$/.test(input) || Number(input) < 1) return { invalid: true } as const;
  const limit = Number(input);
  const remaining = limit - value.length;
  // Select a complete character when a browser limit splits a surrogate pair.
  const start =
    limit -
    Number(
      /[\ud800-\udbff]/u.test(value.charAt(limit - 1)) &&
        /[\udc00-\udfff]/u.test(value.charAt(limit)),
    );
  return {
    invalid: false,
    remaining,
    excess: remaining < 0 ? { start, end: value.length } : null,
  } as const;
}
