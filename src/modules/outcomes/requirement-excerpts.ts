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
    "minimum qualifications",
    "required skills",
    "must have",
    "must-have",
    "must-haves",
    "必備",
    "必備條件",
    "必備技能",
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
    "optional",
    "nice to have",
    "nice-to-have",
    "nice-to-haves",
    "加分",
    "加分條件",
    "加分項目",
    "歓迎",
    "歓迎条件",
    "歓迎要件",
    "歓迎スキル",
  ].map((label) => [label, "preferred"] as const),
]);
const bullet = /^(?:[-*+]\s+|[•●▪・‣]\s*|\d{1,2}[.)、]\s*)/u;

function heading(value: string) {
  return labels.get(
    value
      .trim()
      .replace(/^#{1,6}\s+/, "")
      .replace(/^【(.+)】$/u, "$1")
      .replace(/^\*\*(.+)\*\*$/, "$1")
      .trim()
      .toLowerCase(),
  );
}

/** Classify only explicit labels and contiguous list items. Preserve original UTF-16 offsets. */
export function requirementExcerpts(description: string) {
  const candidates: Excerpt[] = [];
  let section: Priority | null = null;
  for (const line of description.matchAll(/[^\r\n]+/gu)) {
    const trimmed = line[0].trim();
    if (!trimmed) continue;
    const normalized = trimmed.normalize("NFKC");
    const body = normalized.replace(bullet, "");
    const colon = body.indexOf(":");
    const label = heading(colon < 0 ? body : body.slice(0, colon));
    if (label && (colon < 0 || !body.slice(colon + 1).trim())) {
      section = label;
      continue;
    }
    if (body === normalized || !body || body.endsWith(":")) section = null;
    const start = line.index + line[0].indexOf(trimmed);
    const text = [...trimmed].slice(0, 500).join("");
    candidates.push({ text, start, end: start + text.length, priority: label ?? section });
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
