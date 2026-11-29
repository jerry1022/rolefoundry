import type { tracks } from "../../skills/catalog";
import type { CareerPathId } from "../../jobs/specializations";
import type { jobLevels } from "../../jobs/model";

export interface Classification {
  specialization: CareerPathId;
  track: (typeof tracks)[number];
}

interface TitleRule {
  specialization: CareerPathId;
  pattern: RegExp;
  /** Generic titles (data analyst, solutions engineer) also need an AI-dense description. */
  needsAiContext: boolean;
}

/** Most specific first; the first matching rule decides the career path. */
const titleRules: readonly TitleRule[] = [
  {
    specialization: "ai-research",
    pattern:
      /research (scientist|engineer)|\bresearcher\b|alignment|interpretability|pre-?training|post-?training|reinforcement learning|\brlhf\b|frontier (model|research)/i,
    needsAiContext: false,
  },
  {
    specialization: "computer-vision-edge",
    pattern:
      /computer vision|\bperception\b|vision (engineer|scientist)|edge ai|on-device (ml|ai)|\bslam\b/i,
    needsAiContext: false,
  },
  {
    specialization: "mlops-platform",
    pattern:
      /\bml ?ops\b|\b(ml|ai|model|training|inference) (platform|infrastructure|infra|systems|serving|reliability)\b|\binference\b|model serving|\bgpu\b|accelerator|supercomputing/i,
    needsAiContext: false,
  },
  {
    specialization: "ai-design-content",
    pattern:
      /\b(designer|design|writer|content|creative)\b.*\b(ai|generative|model)\b|\b(ai|generative) (designer|writer|artist)\b|conversation designer/i,
    needsAiContext: false,
  },
  {
    specialization: "ai-product-consulting",
    pattern:
      /\b(product manager|product lead|product owner|pm|program manager)\b.*\b(ai|ml|models?|llms?|agents?)\b|\b(ai|ml|llm) product\b|\bai (consultant|strategist|advisor)\b|applied ai (lead|manager)/i,
    needsAiContext: false,
  },
  {
    specialization: "ai-product-consulting",
    pattern: /forward[- ]deployed|solutions? (architect|engineer|consultant)|\bproduct manager\b/i,
    needsAiContext: true,
  },
  {
    specialization: "ai-automation-operations",
    pattern:
      /\bai (operations|automation|enablement)\b|\bai ops\b|\bai (trainer|tutor)\b|data annotat/i,
    needsAiContext: false,
  },
  {
    specialization: "ai-automation-operations",
    pattern: /automation (engineer|specialist)/i,
    needsAiContext: true,
  },
  {
    specialization: "data-engineering",
    pattern: /data (engineer|platform|infrastructure)|analytics engineer|\betl\b/i,
    needsAiContext: true,
  },
  {
    specialization: "data-analytics-science",
    pattern:
      /data scien|data analyst|\banalytics\b|quantitative (analyst|researcher)|statistician|decision scien/i,
    needsAiContext: true,
  },
  {
    specialization: "machine-learning",
    pattern:
      /machine learning|\bml\b|deep learning|applied scientist|recommend(er|ation)|\branking\b|\bnlp\b|speech recognition/i,
    needsAiContext: false,
  },
  {
    specialization: "ai-llm-applications",
    pattern:
      /\bllms?\b|\bai engineer|applied ai|generative ai|\bgen ?ai\b|prompt engineer|\brag\b|\bagents?\b|\bagentic\b|\bai\b.*\b(engineer|developer)\b/i,
    needsAiContext: false,
  },
  {
    specialization: "ai-llm-applications",
    pattern: /\b(engineer|developer|architect)\b/i,
    needsAiContext: true,
  },
];

const aiTerms =
  /\b(llms?|large language models?|machine learning|generative ai|neural networks?|transformers?|fine-tun\w*|embeddings?|retrieval|prompt\w*|inference|model training|deep learning|ai models?|agents?)\b/gi;
/** Distinct AI terms a description needs before a generic title counts as AI work. */
const aiContextThreshold = 3;

const trackOf: Record<CareerPathId, (typeof tracks)[number]> = {
  "ai-llm-applications": "Engineering & data",
  "machine-learning": "Engineering & data",
  "data-analytics-science": "Engineering & data",
  "data-engineering": "Engineering & data",
  "mlops-platform": "Engineering & data",
  "computer-vision-edge": "Engineering & data",
  "ai-research": "Engineering & data",
  "ai-product-consulting": "Product & strategy",
  "ai-automation-operations": "Marketing & operations",
  "ai-design-content": "Design & content",
};

export function aiTermCount(text: string): number {
  return new Set((text.match(aiTerms) ?? []).map((term) => term.toLowerCase())).size;
}

/** Returns null for postings that are not AI-related; those are skipped, never closed. */
export function classify(title: string, descriptionText: string): Classification | null {
  let context: boolean | undefined;
  for (const rule of titleRules) {
    if (!rule.pattern.test(title)) continue;
    if (rule.needsAiContext) {
      context ??= aiTermCount(descriptionText) >= aiContextThreshold;
      if (!context) continue;
    }
    return { specialization: rule.specialization, track: trackOf[rule.specialization] };
  }
  return null;
}

/** Only explicit title signals set a level; anything else stays unknown. */
export function inferLevel(title: string): (typeof jobLevels)[number] | null {
  if (/\bintern(ship)?\b|\bco-?op\b/i.test(title)) return "Intern";
  if (/\b(head of|director|vp|vice president|lead|manager|principal)\b/i.test(title)) return "Lead";
  if (/\b(senior|sr\.?|staff)\b/i.test(title)) return "Senior";
  if (/\b(junior|jr\.?|entry[- ]level|new grad|graduate|associate)\b/i.test(title)) return "Entry";
  return null;
}

/** The smallest explicit "N+ years" figure, when the posting states one. */
export function experienceYears(texts: readonly string[]): number | null {
  let found: number | null = null;
  for (const text of texts)
    for (const match of text.matchAll(/\b(\d{1,2})\+?\s*(?:-\s*\d{1,2}\s*)?years?\b/gi)) {
      const years = Number(match[1]);
      if (years <= 30 && (found === null || years < found)) found = years;
    }
  return found;
}
