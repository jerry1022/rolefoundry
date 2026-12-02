import type { TextBlock } from "./html";
import { crawlLimits } from "./model";

export type SectionKind = "summary" | "responsibilities" | "requirements" | "preferred" | "other";

export interface DescriptionSections {
  summary: string | null;
  responsibilities: string[];
  requirements: string[];
  preferred: string[];
}

/**
 * Ordered: the first matching rule wins, so "preferred qualifications" is not mandatory and
 * "you might thrive in this role if" is a requirement rather than a responsibility.
 */
const headingRules: [SectionKind, RegExp][] = [
  [
    "other",
    /benefit|perk|compensation|salary|\bpay\b|equal (employment )?opportunit|\beeo\b|accommodation|visa|sponsorship|logistics|how we('|’)re different|deadline|privacy|disclaimer|annual (base|salary)/i,
  ],
  [
    "preferred",
    /prefer|nice[- ]to[- ]have|bonus|\bplus\b|strong candidates may|ideal(ly)?\b|stand out|extra credit/i,
  ],
  [
    "requirements",
    /requirement|qualification|what you('|’)?ll (need|bring)|what we('|’)re looking for|you (have|bring|should have|may be a good fit|might thrive)|who you are|about you|must[- ]have|skills|experience|minimum|good fit|we expect|expect you|seeking someone|background (might|may|should)|you('|’)?ll thrive|thrive in/i,
  ],
  [
    "responsibilities",
    /responsib|what you('|’)?ll (do|be doing|work on)|what you will (do|work on)|in this role|day[- ]to[- ]day|your (impact|role|work)|key duties|duties|you will\b|the work/i,
  ],
  [
    "summary",
    /about (the|this) (role|team|position|job|opportunity)|overview|the role|summary|the team|mission/i,
  ],
  ["other", /^about\b/i],
];

export function headingKind(text: string): SectionKind {
  for (const [kind, pattern] of headingRules) if (pattern.test(text)) return kind;
  return "other";
}

function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1),
    sentence = cut.lastIndexOf(". ");
  return (sentence > max * 0.6 ? cut.slice(0, sentence + 1) : cut.replace(/\s+\S*$/, "")) + "…";
}

const usable = (text: string) => text.length >= 3 && /[\p{L}]/u.test(text);

/** Map description blocks into publishable sections without inventing content. */
export function describe(blocks: readonly TextBlock[]): DescriptionSections {
  const result: DescriptionSections = {
      summary: null,
      responsibilities: [],
      requirements: [],
      preferred: [],
    },
    summary: string[] = [];
  let section: SectionKind = "summary";
  for (const block of blocks) {
    if (block.kind === "heading") {
      section = headingKind(block.text);
      continue;
    }
    if (!usable(block.text)) continue;
    const text = clip(block.text, crawlLimits.itemChars);
    if (section === "summary") {
      if (block.kind === "text") summary.push(block.text);
    } else if (
      section === "responsibilities" ||
      section === "requirements" ||
      section === "preferred"
    ) {
      // Paragraph-only sections still count, but long prose stays out of list fields.
      if (block.kind === "item" || block.text.length <= crawlLimits.itemChars)
        result[section].push(text);
    }
  }
  const joined = summary.join(" ").replace(/\s+/g, " ").trim();
  result.summary = joined ? clip(joined, crawlLimits.summaryChars) : null;
  result.responsibilities = unique(result.responsibilities).slice(0, crawlLimits.responsibilities);
  result.requirements = unique(result.requirements);
  result.preferred = unique(result.preferred);
  return result;
}

function unique(values: string[]): string[] {
  const seen = new Set<string>();
  return values.filter((value) => {
    const key = value.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
