import type { PublishedJob } from "../jobs/model";
import {
  discoverableOpening,
  hasRecentSourceValidation,
  latestSourceCheck,
} from "../jobs/source-checks";
import { companyKey } from "../jobs/company-directory";
import { practiceSources, type PracticeCase } from "./role-practice";

// These are literal terms to look for, not a claim of qualification or title equivalence.
export const practiceTerms = {
  "late-events": [
    "data pipelines",
    "data pipeline",
    "data/ML pipelines",
    "data processing",
    "recommendation systems",
    "資料管線",
    "資料處理",
    "データ処理",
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
    "分散式系統",
    "レイテンシ",
    "分散システム",
    "スループット",
  ],
  "review-queue": [
    "error analysis",
    "model evaluation",
    "evaluation metrics",
    "quality metrics",
    "evals",
    "模型評估",
    "評估指標",
    "評価指標",
    "モデル評価",
  ],
  support: [
    "AI agents",
    "agentic workflows",
    "agent loops",
    "customer support",
    "automation",
    "客服自動化",
    "AI 代理",
    "AIエージェント",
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
    "使用者體驗",
    "ユーザー体験",
    "ユーザビリティ",
  ],
  formats: [
    "video generation",
    "video editing",
    "motion design",
    "content creation",
    "video systems",
    "影片剪輯",
    "影片生成",
    "動画生成",
    "動画編集",
  ],
  voice: [
    "brand voice",
    "brand guidelines",
    "user research",
    "experimental design",
    "A/B testing",
    "實驗設計",
    "品牌語調",
    "ユーザー調査",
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

export function practiceCheckDate(job: PublishedJob, now: number) {
  return latestSourceCheck(
    job.sources.filter(
      (s) => s.freshness === "current" && Date.parse(s.lastValidatedAt ?? "") <= now,
    ),
  );
}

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
            checked: practiceCheckDate(job, now),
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
export type PracticeEvidence = { topic: Topic; index: number; term: string; start: number };

type PracticeOpening = {
  job: PublishedJob;
  examples: PracticeEvidence[];
  mandatory: number;
  suggestion?: PracticeEvidence;
};

const topicRules = new Map(
  practiceSources.map(({ id }) => [id, practiceTerms[id].map((term) => literal(term, true))]),
);
function lineKey(text: string) {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

function topicEvidence(
  job: { requirements: readonly { text: string }[] },
  topics: Iterable<Topic>,
) {
  const candidates = new Map<Topic, PracticeEvidence[]>();
  for (const topic of topics) {
    const patterns = topicRules.get(topic) ?? [];
    const matches: PracticeEvidence[] = [];
    job.requirements.forEach(({ text }, index) => {
      for (const pattern of patterns) {
        const match = pattern.exec(text);
        if (!match) continue;
        matches.push({ topic, index, term: match[0], start: match.index });
        break;
      }
    });
    if (matches.length) candidates.set(topic, matches);
  }
  return candidates;
}

export type DescriptionLine = { text: string; priority: "mandatory" | "preferred" | null };
export function descriptionOrder(requirements: readonly DescriptionLine[]) {
  type Position = Pick<PracticeEvidence, "index" | "start">;
  const rank = ({ index }: Position) =>
    requirements[index].priority === "mandatory"
      ? 0
      : requirements[index].priority === "preferred"
        ? 1
        : 2;
  return (a: Position, b: Position) => rank(a) - rank(b) || a.index - b.index || a.start - b.start;
}

// A pasted description has no public role ID. Keep offsets local and emit at
// most one example per authored question, preferring explicit requirements.
export function descriptionScenarios(requirements: readonly DescriptionLine[]) {
  const order = descriptionOrder(requirements);
  const candidates = topicEvidence({ requirements }, topicRules.keys());
  return practiceSources
    .flatMap((item) => {
      const best = candidates.get(item.id)?.sort(order)[0];
      return best ? [{ item, ...best }] : [];
    })
    .sort(order);
}

// Find one distinct requirement per practiced topic. A broad requirement may cover two
// topics, so reassign it when another line can support the previous topic instead.
export function practiceOpenings(
  jobs: readonly PublishedJob[],
  topics: readonly Topic[],
  now: number,
): PracticeOpening[] {
  const attempted = new Set(topics);
  if (attempted.size < 2) return [];
  const rows = jobs.flatMap((job) => {
    if (!discoverableOpening(job, now) || !hasRecentSourceValidation(job.sources, now)) return [];
    const candidates = topicEvidence(job, attempted);
    const keys = job.requirements.map((row) => lineKey(row.text));
    if (candidates.size < 2) return [];
    const required = ({ index }: PracticeEvidence) =>
      Number(job.requirements[index].priority === "mandatory");
    const evidence = new Map<string, PracticeEvidence>();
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

// When no multi-topic role is available, show one practiced topic per job.
// A suggestion must come from a separate line of that same publication.
export function practiceSuggestions(
  jobs: readonly PublishedJob[],
  topics: readonly Topic[],
  now: number,
): PracticeOpening[] {
  const tried = new Set(topics);
  if (!tried.size) return [];
  const untried = practiceSources.filter((item) => !tried.has(item.id));
  const rows = jobs.flatMap((job) => {
    if (!discoverableOpening(job, now) || !hasRecentSourceValidation(job.sources, now)) return [];
    const required = ({ index }: PracticeEvidence) =>
      Number(job.requirements[index].priority === "mandatory");
    const options = Array.from(topicEvidence(job, tried).values())
      .flat()
      .sort((a, b) => required(b) - required(a));
    if (!options.length) return [];
    const extra = topicEvidence(
      job,
      untried.map((item) => item.id),
    );
    const next = Array.from(extra.values())
      .flat()
      .sort((a, b) => required(b) - required(a));
    const key = (row: PracticeEvidence) => lineKey(job.requirements[row.index].text);
    const primary =
      options.find((row) => next.some((other) => key(row) !== key(other))) ?? options[0];
    const suggestion = next.find((other) => key(primary) !== key(other));
    return [{ job, examples: [primary], suggestion, mandatory: required(primary) }];
  });
  return rows.sort(
    (a, b) => Number(!!b.suggestion) - Number(!!a.suggestion) || b.mandatory - a.mandatory,
  );
}
