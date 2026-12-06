import type { TextBlock } from "./html";
import { crawlLimits } from "./model";

export type SectionKind =
  "summary" | "impact" | "responsibilities" | "requirements" | "preferred" | "other";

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
  ["impact", /^(?:the )?impact you(?:['’]ll| will) make\b/i],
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

const postingTag = /^#li-[a-z0-9]+(?:[-_][a-z0-9]+)*$/i;
const usable = (text: string) =>
  text.length >= 3 && /[\p{L}]/u.test(text) && !postingTag.test(text);
const inlinePreferred =
  /^(?:bonus(?: points)?|preferred(?: qualifications?)?|nice[- ]to[- ]haves?)\s*(?::|[–—])\s*\S/i;

const choiceIntro = /\b(?:at least one|one or more|any one|one)\s+of\s*:?$/i;
/** The skill-tag array cannot represent alternatives within one requirement. */
export const hasChoiceQualifier = (text: string) =>
  /\b(?:at least one|one or more|any one|one)\s+of\s*:/i.test(text);

/** Some ATS lists put Japanese bullet continuations in a div after the parent li. */
function groupChoiceContinuations(blocks: readonly TextBlock[]): TextBlock[] {
  const grouped: TextBlock[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i],
      options: string[] = [];
    if (block.kind !== "heading" && choiceIntro.test(block.text)) {
      while (blocks[i + 1]?.kind === "text" && /^・\s*\S/u.test(blocks[i + 1].text)) {
        options.push(blocks[++i].text.replace(/^・\s*/u, ""));
      }
    }
    grouped.push(
      options.length
        ? { ...block, text: `${block.text.replace(/:$/, "")}: ${options.join("; ")}` }
        : block,
    );
  }
  return grouped;
}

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
  let beforeResponsibilityItems = false;
  let responsibilityIntro: string | null = null;
  for (const block of groupChoiceContinuations(blocks)) {
    if (block.kind === "heading") {
      section = headingKind(block.text);
      beforeResponsibilityItems =
        section === "responsibilities" && result.responsibilities.length === 0;
      continue;
    }
    if (!usable(block.text)) continue;
    // Some postings start the responsibilities section with the role introduction.
    if (section === "responsibilities" && beforeResponsibilityItems) {
      if (block.kind === "item") beforeResponsibilityItems = false;
      if (block.kind === "text" && block.text.length >= 100 && !responsibilityIntro)
        responsibilityIntro = block.text;
    }
    const text = clip(block.text, crawlLimits.itemChars);
    const destination =
      section === "requirements" && inlinePreferred.test(block.text) ? "preferred" : section;
    if (destination === "summary" || destination === "impact") {
      if (block.kind === "text") summary.push(block.text);
      else if (destination === "impact") result.responsibilities.push(text);
    } else if (
      destination === "responsibilities" ||
      destination === "requirements" ||
      destination === "preferred"
    ) {
      // Paragraph-only sections still count, but long prose stays out of list fields.
      if (block.kind === "item" || block.text.length <= crawlLimits.itemChars)
        result[destination].push(text);
    }
  }
  const joined = summary.join(" ").replace(/\s+/g, " ").trim();
  const intro = joined || responsibilityIntro;
  result.summary = intro ? clip(intro, crawlLimits.summaryChars) : null;
  const promoted =
    !joined && responsibilityIntro ? clip(responsibilityIntro, crawlLimits.itemChars) : null;
  result.responsibilities = unique(
    result.responsibilities.filter((item) => item !== promoted),
  ).slice(0, crawlLimits.responsibilities);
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
