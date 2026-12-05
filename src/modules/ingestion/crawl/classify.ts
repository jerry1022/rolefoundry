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
      /research (scientist|engineer)|\bresearcher\b|interpretability|pre-?training|post-?training|reinforcement learning|\brlhf\b|frontier (model|research)/i,
    needsAiContext: false,
  },
  { specialization: "ai-research", pattern: /\balignment\b/i, needsAiContext: true },
  {
    specialization: "computer-vision-edge",
    pattern: /computer vision|vision (engineer|scientist)|edge ai|on-device (ml|ai)|\bslam\b/i,
    needsAiContext: false,
  },
  { specialization: "computer-vision-edge", pattern: /\bperception\b/i, needsAiContext: true },
  {
    specialization: "mlops-platform",
    pattern:
      /\bml ?ops\b|\b(ml|ai|model|training|inference) (platform|infrastructure|infra|systems|serving|reliability)\b|\binference\b|model serving|\bgpus?\b|supercomputing/i,
    needsAiContext: false,
  },
  { specialization: "mlops-platform", pattern: /\baccelerators?\b/i, needsAiContext: true },
  {
    specialization: "ai-design-content",
    pattern:
      /\b(designer|design|writer|content|creative)\b.*\b(ai|generative|model)\b|\b(ai|generative) (designer|writer|artist)\b|conversation designer/i,
    needsAiContext: false,
  },
  {
    specialization: "ai-product-consulting",
    pattern:
      /\b(product manager|product lead|product owner|pm|program manager)\b.*\b(ai|ml|models?|llms?|agents?)\b|\b(ai|ml|llm) product\b|\bai (consultant|strategist|advisor)\b|applied ai (lead|manager|architect\w*|architecture|delivery)|\bai architect\w*|delivery lead/i,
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
      /\bllms?\b|\bai engineer|applied ai|generative ai|\bgen ?ai\b|prompt engineer|\brag\b|\bai agents?\b|\bagentic\b|\bai\b.*\b(engineer|developer)\b/i,
    needsAiContext: false,
  },
  { specialization: "ai-llm-applications", pattern: /\bagents?\b/i, needsAiContext: true },
  {
    specialization: "ai-llm-applications",
    pattern: /\b(engineer|developer|architect)\b/i,
    needsAiContext: true,
  },
];

/**
 * Business functions that sit next to AI work without being it (a recruiter for an applied AI
 * team, AI infrastructure supply chain). Hard matches are always skipped; soft matches only
 * when the title names no technical role ("ML Engineer, Policy & Safety" stays).
 */
const excludedFunctions =
  /\b(recruit\w*|talent|counsel|legal|attorney|paralegal|people (research|partner|operations)|supply chain|demand planning|cost management|accounting|payroll|tax)\b/i;
const businessFunctions =
  /\b(gtm|go-to-market|sales|account executive|business development|policy|compliance|enforcement|finance|financial|communications|executive assistant)\b/i;
const technicalRole = /\b(engineer\w*|scientist|researcher|developer)\b/i;
/** Regional or business leadership ("Head of ASEAN, Applied AI") unless it leads technical work. */
const businessLead = /^head of (?!.*\b(engineering|research|ml|machine learning|data|science)\b)/i;

const aiTerms =
  /\b(llms?|large language models?|machine learning|generative ai|neural networks?|transformers?|fine-tun\w*|embeddings?|retrieval|prompt\w*|inference|model training|deep learning|ai models?|agents?)\b/gi;
/** Distinct AI terms the role sections need before a generic title counts as AI work. */
const aiContextThreshold = 3;
const deploymentStrategist = /\bai[- ]deployment[- ]strategist\b/i;
const fieldTechnologyOfficer = /\bfield (?:cto|chief technology officer)\b/i;
const enterpriseAiWork =
  /\b(?:enterprise ai|ai (?:adoption|expertise|roadmaps?|strateg(?:y|ies)|solutions?))\b/i;
const technicalDelivery =
  /\b(?:model (?:selection|evaluation|deployment)|(?:deployment|solutions?) architecture|evaluation plans?)\b/i;
const technicalProgramTitle = /\btechnical (?:program|programme) (?:manager|lead)\b/i;
const programDelivery = /\b(?:lead|manage|own|drive|deliver|coordinate)\b/i;
const modelProgram =
  /\b(?:active[- ]learning (?:loops?|pipelines?)|(?:machine learning|ml|ai|llms?) (?:training|pipelines?|platforms?|infrastructure|serving)|model (?:training|evaluation|serving|deployment))\b/i;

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
export function classify(
  title: string,
  descriptionText: string,
  responsibilities: readonly string[] = [],
): Classification | null {
  if (
    excludedFunctions.test(title) ||
    businessLead.test(title) ||
    (businessFunctions.test(title) && !technicalRole.test(title))
  )
    return null;
  let context: boolean | undefined;
  for (const rule of titleRules) {
    if (!rule.pattern.test(title)) continue;
    if (rule.needsAiContext) {
      context ??= aiTermCount(descriptionText) >= aiContextThreshold;
      if (!context) continue;
    }
    return { specialization: rule.specialization, track: trackOf[rule.specialization] };
  }
  if (
    ((deploymentStrategist.test(title) ||
      (fieldTechnologyOfficer.test(title) && enterpriseAiWork.test(descriptionText))) &&
      technicalDelivery.test(descriptionText)) ||
    (technicalProgramTitle.test(title) &&
      responsibilities.some((line) => programDelivery.test(line) && modelProgram.test(line)))
  )
    return { specialization: "ai-product-consulting", track: trackOf["ai-product-consulting"] };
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
