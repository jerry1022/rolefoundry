import { normalizeRequirementText } from "../skills/requirement-text";
type Priority = "mandatory" | "preferred";
type Excerpt = {
  text: string;
  start: number;
  end: number;
  priority: Priority | null;
};

const labels = new Map<string, Priority>([
  ...[
    "mandatory",
    "required",
    "required qualifications",
    "minimum requirements",
    "mandatory requirements",
    "required experience",
    "minimum qualifications",
    "required skills",
    "must have",
    "must-have",
    "must-haves",
    "必備",
    "必備條件",
    "必備技能",
    "必備資格",
    "必備能力",
    "基本必備條件",
    "必要技能",
    "必須資格",
    "必須経験",
    "必須スキル・経験",
    "必要條件",
    "必須",
    "必須条件",
    "必須要件",
    "必須スキル",
  ].map((label) => [label, "mandatory"] as const),
  ...[
    "preferred",
    "preferred qualifications",
    "preferred skills",
    "preferred experience",
    "preferred requirements",
    "optional",
    "nice to have",
    "nice-to-have",
    "nice-to-haves",
    "加分",
    "加分條件",
    "加分項目",
    "加分項",
    "加分技能",
    "加分能力",
    "優先條件",
    "歓迎経験",
    "歓迎スキル・経験",
    "歓迎",
    "歓迎条件",
    "歓迎要件",
    "歓迎スキル",
  ].map((label) => [label, "preferred"] as const),
]);
const bullet = /^(?:[-*+]\s+|[•●▪・‣◦◆◇■□▶▸✓✔]\s*|(?:\(\d{1,2}\)|\d{1,2}(?:[)、]|\.(?!\d)))\s*)/u;
const pairs = new Map([
  ["【", "】"],
  ["〖", "〗"],
  ["〔", "〕"],
  ["[", "]"],
  ["(", ")"],
  ["「", "」"],
  ["**", "**"],
]);

function explicitLabel(value: string) {
  let body = value.replace(/^#{1,6}\s+/, "");
  const open = body.startsWith("**") ? "**" : body[0];
  const close = pairs.get(open);
  if (close) {
    const end = body.indexOf(close, open.length);
    if (end < 0) return;
    const label = body.slice(open.length, end).trim().replace(/:$/, "").trim();
    const tail = body
      .slice(end + close.length)
      .trim()
      .replace(/^:\s*/, "");
    // A bold skill can itself be a list item. Bracketed section names end the prior list.
    if (!tail && !labels.has(label.toLowerCase()) && open !== "**" && open !== "(")
      return { boundary: true };
    if (/^(?:ではない|ではありません|非必須|並非|不需要|不要|not\b)/i.test(tail))
      return { boundary: true };
    body = label + ":" + tail;
  }
  const colon = body.indexOf(":");
  const label = (colon < 0 ? body : body.slice(0, colon)).trim().toLowerCase();
  const priority = labels.get(label);
  if (!priority) return;
  return { priority, heading: colon < 0 || !body.slice(colon + 1).trim() };
}

/** Classify only explicit labels and contiguous list items. Preserve original UTF-16 offsets. */
export function requirementExcerpts(description: string) {
  const candidates: Excerpt[] = [];
  let section: Priority | null = null;
  for (const line of description.matchAll(/[^\r\n]+/gu)) {
    const trimmed = line[0].trim();
    if (!trimmed) continue;
    const normalized = normalizeRequirementText(trimmed);
    const body = normalized.replace(bullet, "");
    const label = explicitLabel(body);
    if (label?.heading) {
      section = label.priority;
      continue;
    }
    if (label?.boundary || body === normalized || !body || body.endsWith(":")) section = null;
    const start = line.index + line[0].indexOf(trimmed);
    const text = [...trimmed].slice(0, 500).join("");
    candidates.push({
      text,
      start,
      end: start + text.length,
      priority: label?.priority ?? section,
    });
  }
  // Cap expensive dictionary matching while retaining late qualifications in lengthy postings.
  const rank = (entry: Excerpt) =>
    entry.priority === "mandatory" ? 0 : entry.priority === "preferred" ? 1 : 2;
  const excerpts = candidates
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, 20)
    .sort((a, b) => a.start - b.start);
  return { excerpts, omittedLines: candidates.length - excerpts.length };
}
