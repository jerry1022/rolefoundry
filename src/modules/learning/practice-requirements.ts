import type { PublishedJob } from "../jobs/model";
import {
  discoverableOpening,
  hasRecentSourceValidation,
  latestSourceCheck,
} from "../jobs/source-checks";
import { companyKey } from "../jobs/company-directory";
import type { PracticeCase } from "./role-practice";

// These are literal terms to look for, not a claim of qualification or title equivalence.
export const practiceTerms = {
  "late-events": [
    "data pipelines",
    "data pipeline",
    "data/ML pipelines",
    "data processing",
    "recommendation systems",
    "資料管線",
    "データパイプライン",
  ],
  reconcile: ["SQL", "dashboards", "data quality", "data models", "資料品質", "データ品質"],
  throughput: [
    "throughput",
    "scalability",
    "latency",
    "distributed systems",
    "streaming",
    "吞吐量",
    "スループット",
  ],
  "review-queue": [
    "error analysis",
    "model evaluation",
    "evaluation metrics",
    "quality metrics",
    "evals",
    "模型評估",
    "モデル評価",
  ],
  support: [
    "AI agents",
    "agentic workflows",
    "agent loops",
    "customer support",
    "automation",
    "客服自動化",
    "問い合わせ対応",
  ],
  conflict: ["RAG", "retrieval", "source attribution", "knowledge base", "檢索", "検索拡張生成"],
  undo: [
    "usability testing",
    "user experience",
    "interface design",
    "product design",
    "UX",
    "易用性測試",
    "ユーザビリティ",
  ],
  formats: [
    "video generation",
    "video editing",
    "motion design",
    "content creation",
    "video systems",
    "影片剪輯",
    "動画編集",
  ],
  voice: [
    "brand voice",
    "brand guidelines",
    "user research",
    "experimental design",
    "A/B testing",
    "實驗設計",
    "実験計画",
  ],
} as const satisfies Record<PracticeCase["id"], readonly string[]>;

export type PracticeMatch = {
  job: PublishedJob;
  index: number;
  term: string;
  start: number;
  checked: string | null;
};

function literal(term: string, allowHyphen: boolean) {
  const text = term
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replaceAll(" ", allowHyphen ? "[\\s-]+" : "\\s+");
  return new RegExp("(?<![a-z0-9])" + text + "(?![a-z0-9])", "iu");
}

export function practiceRequirements(
  jobs: readonly PublishedJob[],
  id: PracticeCase["id"],
  now: number,
  keyword = "",
): PracticeMatch[] {
  const custom = keyword.trim().replace(/\s+/g, " ");
  const rules = custom
    ? [literal(custom, false)]
    : practiceTerms[id].map((term) => literal(term, true));
  function find(job: PublishedJob): PracticeMatch | undefined {
    if (!discoverableOpening(job, now)) return;
    // Prefer a mandatory requirement, then the first term in the exercise list.
    for (const priority of ["mandatory", "preferred"] as const) {
      for (const rule of rules) {
        for (const [index, row] of job.requirements.entries()) {
          if (row.priority !== priority) continue;
          const match = rule.exec(row.text);
          if (!match) continue;
          return {
            job,
            index,
            term: match[0],
            start: match.index,
            checked: latestSourceCheck(
              job.sources.filter(
                (s) => s.freshness === "current" && Date.parse(s.lastValidatedAt ?? "") <= now,
              ),
            ),
          };
        }
      }
    }
  }
  const found = jobs.map(find).filter((match) => match !== undefined);
  const rank = ({ job, index }: PracticeMatch) =>
    job.requirements[index].priority === "mandatory" ? 0 : 1;
  // Within each priority show one example per employer before repeats.
  const seen = new Set<string>();
  const groups: PracticeMatch[][] = [[], [], [], []];
  for (const match of found) {
    const priority = rank(match);
    const key = priority + "/" + companyKey(match.job.company);
    groups[priority * 2 + Number(seen.has(key))].push(match);
    seen.add(key);
  }
  return groups.flat();
}

type Topic = PracticeCase["id"];
type Evidence = { topic: Topic; index: number; term: string; start: number };

// Find one distinct requirement per practiced topic. A broad requirement may cover two
// topics, so reassign it when another line can support the previous topic instead.
export function practiceOpenings(
  jobs: readonly PublishedJob[],
  topics: readonly Topic[],
  now: number,
) {
  const patterns = new Map(
    Array.from(
      new Set(topics),
      (topic) => [topic, practiceTerms[topic].map((term) => literal(term, true))] as const,
    ),
  );
  if (patterns.size < 2) return [];
  const rows = jobs.flatMap((job) => {
    if (!discoverableOpening(job, now) || !hasRecentSourceValidation(job.sources, now)) return [];
    const candidates = new Map<Topic, Evidence[]>();
    const keys = job.requirements.map((row) => row.text.trim().replace(/\s+/g, " ").toLowerCase());
    for (const [topic, rules] of patterns) {
      const matches: Evidence[] = [];
      job.requirements.forEach(({ text }, index) => {
        for (const rule of rules) {
          const match = rule.exec(text);
          if (!match) continue;
          matches.push({ topic, index, term: match[0], start: match.index });
          break;
        }
      });
      if (matches.length) candidates.set(topic, matches);
    }
    if (candidates.size < 2) return [];
    const required = ({ index }: Evidence) =>
      Number(job.requirements[index].priority === "mandatory");
    const evidence = new Map<string, Evidence>();
    function assign(topic: Topic, seen: Set<string>): boolean {
      const options = [...(candidates.get(topic) ?? [])].sort(
        (a, b) =>
          required(b) - required(a) ||
          Number(evidence.has(keys[a.index])) - Number(evidence.has(keys[b.index])),
      );
      for (const row of options) {
        const key = keys[row.index];
        if (seen.has(key)) continue;
        seen.add(key);
        const previous = evidence.get(key);
        if (previous && !assign(previous.topic, seen)) continue;
        evidence.set(key, row);
        return true;
      }
      return false;
    }
    for (const topic of candidates.keys()) assign(topic, new Set());
    if (evidence.size < 2) return [];
    const examples = Array.from(evidence.values()).sort(
      (a, b) => required(b) - required(a) || a.index - b.index,
    );
    return [{ job, examples, mandatory: examples.filter(required).length }];
  });
  return rows.sort((a, b) => b.examples.length - a.examples.length || b.mandatory - a.mandatory);
}
