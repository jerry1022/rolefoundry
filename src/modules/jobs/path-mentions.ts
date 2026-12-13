import type { PublishedJob } from "./model";
import { getCareerPath, type CareerPathId } from "./specializations";
import { roleSearchTitles } from "./role-search-titles";

// A literal mention is a reason to read the posting. It does not change its
// classification or imply the applicant needs that skill.
const terms: Record<CareerPathId, string[]> = {
  "ai-llm-applications": ["LLM", "LLMs", "retrieval augmented generation", "large language models"],
  "machine-learning": ["machine learning", "deep learning", "深度學習", "深層学習"],
  "data-analytics-science": ["data analysis", "data analytics", "data science", "資料分析"],
  "data-engineering": [
    "data engineering",
    "data pipeline",
    "data pipelines",
    "data warehouse",
    "data warehouses",
    "資料工程",
    "データパイプライン",
  ],
  "mlops-platform": ["model serving", "model deployment", "ML infrastructure"],
  "computer-vision-edge": ["image recognition", "object detection", "物件偵測", "物体検出"],
  "ai-product-consulting": ["product management", "AI consulting", "technical PM"],
  "ai-automation-operations": ["AI workflows", "automation", "automate workflows", "自動化"],
  "ai-research": ["AI research", "ML research", "machine learning research"],
  "ai-design-content": [
    "content creation",
    "AI content",
    "generative design",
    "AI writing",
    "AI video",
    "內容生成",
    "コンテンツ生成",
  ],
};
export type PathMention = {
  job: PublishedJob;
  term: string;
} & ({ field: "title" | "responsibility" } | { field: "mandatory" | "preferred"; index: number });

export function otherPathMentions(path: CareerPathId, jobs: PublishedJob[]) {
  const phrases = [
    ...terms[path],
    ...getCareerPath(path).aliases,
    ...Object.values(roleSearchTitles[path]).flat(),
  ];
  const alternatives = [...new Set(phrases)]
    .sort((a, b) => b.length - a.length)
    .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replaceAll(" ", "[\\s-]+"));
  // Match acronyms as complete words, allowing adjacent Chinese/Japanese characters.
  const words = new RegExp("(?<![a-z0-9])(?:" + alternatives.join("|") + ")(?![a-z0-9])", "iu");
  function mention(job: PublishedJob): PathMention | undefined {
    if (job.specialization === path) return;
    const title = words.exec(job.title);
    if (title) return { job, field: "title", term: title[0] };
    for (const field of ["mandatory", "preferred"] as const) {
      for (const [index, row] of job.requirements.entries()) {
        if (row.priority !== field) continue;
        const match = words.exec(row.text);
        if (match) return { job, field, index, term: match[0] };
      }
    }
    for (const duty of job.responsibilities) {
      const match = words.exec(duty);
      if (match) return { job, field: "responsibility", term: match[0] };
    }
  }
  const rank = { title: 0, mandatory: 1, preferred: 2, responsibility: 3 };
  return jobs
    .map(mention)
    .filter((row) => row !== undefined)
    .sort((a, b) => rank[a.field] - rank[b.field])
    .slice(0, 3);
}
