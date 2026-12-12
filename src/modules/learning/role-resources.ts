import { promptCourse } from "./prompt-benchmark";
import { normalizeRequirementText } from "../skills/requirement-text";
import type { PublishedJob } from "../jobs/model";
import type { CoursePage, LearningCourse } from "./model";
import type { CourseCatalog } from "./ports";
import {
  courseLessons,
  dataAnalyticsCourse,
  pydanticWorkflowsCourse,
  pytorchCourse,
} from "./course-lessons";

export type RoleSkillTopic = {
  skill: string;
  requirementIndex: number;
};

const dataAgentObservations =
  /\b(?:(?:data|sql|analytics) agents? (?:observability|performance|evaluation|evals?|traces?)|(?:evaluat(?:e|ing)|trac(?:e|ing)|monitor(?:ing)?|benchmark(?:ing)?) (?:sql |analytics |data )agents?)\b|(?:資料|数据|データ|SQL)\s*(?:代理|智能体|エージェント)\s*(?:的|の)?\s*(?:效能|評估|评估|性能|追蹤|評価|トレース)/i;

const requirementCourseTopics = [
  {
    key: "llm-regression-testing",
    pattern:
      /\b(?:llm (?:regression test(?:s|ing)?|evals? in ci)|model[- ]graded eval(?:s|uation)?|ci for llms?)\b|LLM\s*(?:回歸測試|回帰テスト)/i,
    query: "Automated Testing for LLMOps",
    path: "/courses/automated-testing-llmops",
    lessonSkill: "evaluation",
  },
  {
    key: "rag-query-routing",
    pattern:
      /\b(?:rag (?:query )?rout(?:er|ing)|router query engine|query rout(?:ing|ers?) (?:in|for|with) (?:agentic )?rag)\b|RAG\s*(?:的|の)?\s*(?:查詢|查询|クエリ)?\s*(?:分流|路由|ルーティング|振り分け)/i,
    query: "Building Agentic RAG",
    path: courseLessons["rag-query-routing"].path,
    lessonSkill: courseLessons["rag-query-routing"].skill,
  },
  {
    key: "data-agent-observations",
    pattern: dataAgentObservations,
    query: "Building and Evaluating Data Agents",
    path: courseLessons["data-agent-observations"].path,
    lessonSkill: courseLessons["data-agent-observations"].skill,
  },
  {
    key: "answer-guardrail",
    pattern:
      /\b(?:(?:llm|generative ai|ai (?:output|response)|llm (?:output|response)) guardrails?|guardrails? for (?:llms?|generative ai|ai (?:responses|outputs)))\b|(?:LLM|生成式\s*AI|生成AI)\s*(?:的|の)?\s*(?:輸出|输出|出力)?\s*(?:護欄|护栏|ガードレール)/i,
    query: "Safe and reliable AI via guardrails",
    path: courseLessons["answer-guardrail"].path,
    lessonSkill: courseLessons["answer-guardrail"].skill,
  },
  {
    key: "feature-validation",
    pattern:
      /\b(?:spec(?:ification)?[- ]driven development|(?:coding|code) agent (?:specifications?|acceptance (?:tests?|criteria)))\b|(?:規格|規範|规格)驅動開發|规格驱动开发|仕様駆動開発/i,
    query: "Spec-Driven Development",
    path: courseLessons["feature-validation"].path,
    lessonSkill: courseLessons["feature-validation"].skill,
  },
  {
    key: "support-handoff",
    pattern:
      /\b(?:crewai|multi[- ]agent (?:support|customer service|handoffs?)|(?:ai|llm) agent handoffs?)\b|(?:多代理|多智能体|マルチエージェント)\s*(?:的|の)?\s*(?:客服|交接|移交|引き継ぎ|サポート)/i,
    query: "Multi AI Agent Systems",
    path: courseLessons["support-handoff"].path,
    lessonSkill: courseLessons["support-handoff"].skill,
  },
  {
    key: "rag-evaluation",
    pattern:
      /\b(?:rag (?:evaluation|evals?|grounding)|(?:evaluate|evaluating|benchmark|benchmarking) rag|retrieval evaluation)\b|RAG\s*(?:評估|評測|評価)/i,
    query: "Building and Evaluating Advanced RAG",
    path: "/courses/building-evaluating-advanced-rag",
    lessonSkill: "rag",
  },
  {
    key: "embedding-models",
    pattern:
      /\b(?:embedding models?|(?:text|sentence|vector) embeddings|embedding[- ]based retrieval|dual[- ]encoders?)\b|(?:嵌入模型|向量嵌入|埋め込みモデル)/i,
    query: "Embedding Models",
    path: "/courses/embedding-models-from-architecture-to-implementation",
    lessonSkill: "rag",
  },
  {
    key: "pytorch",
    pattern: /\bpytorch\b/i,
    query: pytorchCourse.title,
    path: pytorchCourse.path,
  },
  {
    key: "vllm",
    pattern: /\bvllm\b/i,
    query: "vLLM",
    path: courseLessons["inference-benchmark"].path,
    lessonSkill: courseLessons["inference-benchmark"].skill,
  },
  {
    key: "multimodal-pipelines",
    pattern: /\bmultimodal data pipelines?\b/i,
    query: "Building Multimodal Data Pipelines",
    path: "/courses/building-multimodal-data-pipelines",
  },
  {
    key: "data-engineering",
    pattern: /\b(?:data engineering|data pipelines?|etl|elt)\b/i,
    query: "Data Engineering",
    path: "/specializations/data-engineering",
  },
  {
    key: "nemo-agents",
    pattern: /\b(?:nemo agent toolkit|agent observability|agent reliability)\b/i,
    query: "NeMo Agent Toolkit",
    path: "/courses/nvidia-nat-making-agents-reliable",
  },
  {
    key: "voice-agents",
    pattern:
      /\b(?:voice ai|voice agents?|speech recognition|speech processing|text[- ]to[- ]speech|speech[- ]to[- ]text|real[- ]time audio|tts|stt)\b/i,
    query: "Building Live Voice Agents",
    path: "/courses/building-live-voice-agents-with-googles-adk",
    lessonSkill: "agents",
  },
  {
    key: "agent-memory",
    pattern:
      /\b(?:agent memory|memory[- ]aware agents?|cross[- ]session memory|semantic tool memory)\b|(?:AI\s*代理|智慧體|智能体|エージェント)\s*(?:的|の)?\s*(?:長期|短期)?(?:記憶|记忆|メモリ)/i,
    query: "Building Memory-Aware Agents",
    path: courseLessons["agent-tool-memory"].path,
    lessonSkill: courseLessons["agent-tool-memory"].skill,
  },
  {
    key: "structured-llm-outputs",
    pattern:
      /\b(?:pydantic|structured (?:llm |model )?outputs?|(?:llm|model) (?:response|output) validation)\b|(?:結構化輸出|结构化输出)|構造化(?:出力|アウトプット)/i,
    query: pydanticWorkflowsCourse.title,
    path: pydanticWorkflowsCourse.path,
    lessonSkill: "agents",
  },
  {
    key: "agent-evaluation",
    pattern:
      /\b(?:(?:ai |llm )?agents? evals?|(?:ai |llm )agents? evaluation|agentic (?:evaluation|evals?)|(?:evaluat(?:e|es|ing)|evaluation of|benchmark(?:ing)?) (?:ai |llm |tool[- ]using )agents?|agents?(?: loops?| workflows?)?,\s*(?:and\s+)?(?:evals?|evaluation))\b|(?:AI\s*代理|智慧體|智能体|エージェント)\s*(?:的|の)?\s*(?:評估|評測|评估|評価)/i,
    query: "Evaluating AI Agents",
    path: "/courses/evaluating-ai-agents",
    lessonSkill: "evaluation",
  },
  {
    key: "production-ml-monitoring",
    pattern:
      /\b(?:(?:data|concept|model|feature|prediction) drift|(?:ml|machine learning) (?:models? )?monitoring|monitor(?:s|ed|ing)? (?:deployed |production )?(?:ml|machine learning) models?)\b|(?:資料|数据|概念|模型)(?:漂移|偏移)|(?:データ|概念|モデル)ドリフト/i,
    query: "Machine Learning in Production",
    path: "/courses/machine-learning-in-production",
  },
  {
    key: "advanced-retrieval",
    pattern:
      /\b(?:retrieval systems?|retrieval architectures?|query expansion|rerank(?:ing|ers?)?|re[- ]ranking|cross[- ]encoders?|semantic search|hybrid search|dense retrieval|vector search)\b|重排序|交叉編碼器|リランキング|クロスエンコーダー/i,
    query: "Advanced Retrieval for AI with Chroma",
    path: "/courses/advanced-retrieval-for-ai",
    lessonSkill: "rag",
  },
  {
    key: "sql-analytics",
    pattern:
      /(?:\bSQL\s+(?:joins?|aggregation|reporting|validation|quer(?:y|ies)|(?:and |for )?(?:data analysis|analytics|reporting))\b|\b(?:report(?:s|ing)?|data analysis|analyt(?:ics|ical)|metrics?)\s+(?:with|using|in) SQL\b|\badvanced SQL\b(?=[^.!?\n]{0,50}\bdata processing\b)|\bSQL\s*(?:(?:進行|做|で|による|を用いた)\s*)?(?:查詢|報表|聚合|結合|集計|(?:資料|數據|データ)?分析|クエリ))/i,
    query: dataAnalyticsCourse.title,
    path: dataAnalyticsCourse.path,
  },
  {
    key: "prompt-benchmark",
    pattern:
      /\b(?:prompt (?:engineering|design|iteration|evaluation|optimization|testing)|(?:design(?:ing|ed)?|test(?:ing|ed)?|(?:evaluat|refin|improv|compar|optimiz)(?:e|ed|ing)) (?:llm )?prompts)\b|提示詞(?:工程|設計|評估|優化|測試)|プロンプト(?:エンジニアリング|の?(?:設計|評価|改善|テスト))/i,
    query: promptCourse.title,
    path: promptCourse.path,
    lessonSkill: "prompting",
  },
  {
    key: "ai-product-pilot",
    pattern:
      /\b(?:pilot(?:ing)?|launch(?:ing|ed)?|ship(?:ping|ped)?|deliver(?:y|ing|ed)?|build(?:ing)?|built|roll(?:ing)? out|evaluat(?:e|ing))\b[^.!?\n]{0,55}\b(?:AI|LLM[- ]based|agentic) (?:products?|prototypes?|pilots?|features?)\b|\bAI (?:pilot projects?|pilots?|product launches|product rollout)\b|AI\s*(?:(?:產品|功能|原型).{0,10}(?:上線|試行|試點|驗證|推出)|(?:試點|試辦|実証実験|導入判断)|(?:製品|プロダクト|機能)の?(?:導入|立ち上げ|リリース|検証))|(?:推出|上線|驗證|交付)\s*AI\s*(?:產品|功能|原型)/i,
    query: "AI for Everyone",
    path: "/courses/ai-for-everyone",
    lessonSkill: "product",
  },
  {
    key: "python-files",
    pattern: /\bpython(?:3(?:\.\d+)?)?\b/i,
    query: "AI Python for Beginners",
    path: courseLessons["python-file-handling"].path,
    lessonSkill: "python",
  },
  {
    key: "production-ml-deployment",
    pattern:
      /\b(?:production (?:ml|machine learning) (?:systems?|models?|services?|pipelines?)|(?:ml|machine learning) (?:models?|systems?|services?) in production|deploy(?:ing|ed|ment of)? (?:real[- ]time )?(?:ml|machine learning) (?:models?|systems?)|(?:ml|machine learning) model deployment)\b|(?:機器學習|机器学习|機械学習|ML)\s*(?:模型|系統|模型系统|モデル|システム)\s*(?:的|の|を)?\s*(?:部署|上線|上线|本番運用|本番環境|デプロイ)/i,
    query: "Machine Learning in Production",
    path: "/courses/machine-learning-in-production",
  },
  {
    key: "recommendation-systems",
    pattern:
      /\b(?:recommender systems?|recommendation (?:systems?|engines?)|collaborative filtering)\b|推薦系統|推荐系统|協同過濾|協調フィルタリング|レコメン[ドダ]ー?システム/i,
    query: "Machine Learning Specialization",
    path: "/specializations/machine-learning",
  },
  {
    key: "applied-ml",
    pattern:
      /\b(?:(?:ml|machine learning) (?:experiments?|experimentation|model (?:selection|evaluation|validation))|evaluat(?:e|ing) (?:ml|machine learning) models?)\b|(?:機器學習|机器学习|機械学習|ML)\s*(?:的|の)?\s*(?:實驗|实验|実験|模型評估|模型评估|モデル評価)/i,
    query: "Machine Learning Specialization",
    path: "/specializations/machine-learning",
  },
  {
    key: "llm-development",
    pattern:
      /\b(?:(?:llm|large language model) (?:development|fine[- ]tuning|pre[- ]?training)|(?:fine[- ]tun(?:e|ing|ed)|pre[- ]?train(?:ing|ed)?) (?:llms?|large language models?))\b|(?:大型語言模型|大语言模型|大規模言語モデル|LLM)\s*(?:的|の|を)?\s*(?:開發|开发|開発|微調|微调|ファインチューニング)|(?:微調|微调)\s*(?:LLM|大型語言模型|大语言模型)/i,
    query: "Generative AI with Large Language Models",
    path: "/courses/generative-ai-with-llms",
  },
  {
    key: "ai-assisted-coding",
    pattern:
      /\b(?:ai[- ]assisted (?:programming|coding|software development)|ai (?:coding (?:assistants?|tools?)|development tools? (?:like|such as|including) (?:claude code|cursor|github copilot))|(?:generative ai|llms?) for (?:coding|software development|unit testing))\b|AI\s*(?:輔助|辅助)\s*(?:程式設計|編程|编程|軟體開發)|AI\s*(?:支援(?:による)?(?:コーディング|開発)|コーディング支援)/i,
    query: "Generative AI for Software Development",
    path: "/specializations/generative-ai-for-software-development",
  },
  {
    key: "agent-workflows",
    pattern:
      /\b(?:agentic workflows?|(?:ai|llm) agent (?:workflows?|frameworks?|orchestration)|agent frameworks?(?=[^.!?\n]{0,55}\b(?:llm|mcp|generative ai)\b)|(?:llm apis?|mcp)[^.!?\n]{0,55}\bagent frameworks?)\b|(?:AI\s*代理|智慧體|智能体|AI\s*エージェント)\s*(?:的|の)?\s*(?:工作流|流程編排|框架|ワークフロー|フレームワーク)/i,
    query: "Agentic AI",
    path: "/courses/agentic-ai",
  },
  {
    key: "generative-ai-tools",
    pattern:
      /\b(?:use|using|apply|applying|proficiency (?:in|with)|experience (?:using|with)) (?:generative ai|genai) tools?\b|(?:運用|使用|活用)\s*(?:生成式\s*AI|生成AI)\s*(?:工具|ツール)|生成AIツール(?:の|を)(?:活用|使用)/i,
    query: "Generative AI for Everyone",
    path: "/courses/generative-ai-for-everyone",
  },
] as const;
type RequirementCourseTopic = (typeof requirementCourseTopics)[number];
type RoleRequirement = PublishedJob["requirements"][number];

// Skip an explicit waiver in the same clause. Keep independent requirements
// such as “No PyTorch experience required, but deploy ML models.”
function mentionsTopic(text: string, pattern: RegExp) {
  const first = pattern.exec(text);
  if (!first) return false;
  if (
    !/\b(?:no|not|without|needn't|don't|doesn't)\b|不需|無需|无需|不要求|不必|不要|不問|必要ありません|必要はありませ|必須では/i.test(
      text,
    )
  )
    return true;
  for (const match of text.matchAll(new RegExp(pattern.source, "gi"))) {
    const before = text.slice(Math.max(0, match.index - 80), match.index);
    const after = text.slice(match.index + match[0].length, match.index + match[0].length + 80);
    if (
      /\b(?:no(?: prior)?(?: experience (?:of|with|in)| knowledge of)?|(?:do not|don't|doesn't|does not) (?:need|require)(?: (?:prior )?experience (?:of|with|in))?|without (?:prior )?experience (?:with|in)|not responsible for)\s*$|(?:不需要?|無需|无需|不要求|不必)(?:具備|具备|熟悉|掌握|有)?\s*$/i.test(
        before,
      ) ||
      /^\s*(?:(?:experience|knowledge|expertise|skills?)\s+)?(?:(?:is|are)\s+)?not (?:needed|necessary|required|expected)\b|^\s*(?:的|の)?(?:相關|相关|実務)?(?:知識|经验|經驗|経験|スキル)?(?:は|が)?(?:不需|無需|无需|不要求|不要|不問|不必|必要ありません|必須ではありませ)/i.test(
        after,
      )
    )
      continue;
    return true;
  }
  return false;
}

function matchesRequirement(
  requirement: Pick<RoleRequirement, "text">,
  topic: RequirementCourseTopic,
) {
  const text = normalizeRequirementText(requirement.text);
  // Reserve this introductory project for file, scripting and data tasks.
  if (
    topic.key === "python-files" &&
    !/\b(?:csv|files?|scripts?|scripting|automation|automate|data (?:processing|cleaning|wrangling|validation)|etl)\b|檔案|文件處理|脚本|腳本|自動化|資料(?:清理|處理|驗證)|データ(?:処理|整形|検証)|ファイル|スクリプト/i.test(
      text,
    )
  )
    return false;
  if (
    topic.key === "structured-llm-outputs" &&
    !/\b(?:llms?|pydantic|ai agents?|language models?)\b|語言模型|语言模型|言語モデル|AI\s*(?:代理|エージェント)/i.test(
      text,
    )
  )
    return false;
  // A data agent evaluation is a narrower topic. Preserve separate agent
  // evaluation mentions elsewhere in the same requirement.
  if (topic.key === "agent-evaluation")
    return mentionsTopic(
      text.replace(new RegExp(dataAgentObservations.source, "gi"), " "),
      topic.pattern,
    );
  return mentionsTopic(
    topic.key === "data-engineering" ? text.replace(/\bmultimodal data pipelines?\b/gi, "") : text,
    topic.pattern,
  );
}

export function requirementCourseMatches(
  requirements: readonly { text: string; priority: RoleRequirement["priority"] | null }[],
) {
  const matches: { topic: RequirementCourseTopic; requirementIndex: number }[] = [];
  const priority = { mandatory: 0, preferred: 1 };
  const ordered = [...requirements.entries()].sort(
    ([, first], [, second]) =>
      (first.priority === null ? 2 : priority[first.priority]) -
      (second.priority === null ? 2 : priority[second.priority]),
  );
  for (const [requirementIndex, requirement] of ordered) {
    for (const topic of requirementCourseTopics) {
      if (
        !matchesRequirement(requirement, topic) ||
        matches.some((entry) => entry.topic.path === topic.path)
      )
        continue;
      matches.push({ topic, requirementIndex });
      if (matches.length === 3) return matches;
    }
  }
  return matches;
}

export function roleSkillTopics(requirements: PublishedJob["requirements"]): RoleSkillTopic[] {
  const topics = new Map<string, RoleSkillTopic>();
  for (const [requirementIndex, requirement] of requirements.entries()) {
    if (requirement.priority !== "mandatory") continue;
    for (const skill of requirement.skills) {
      if (!topics.has(skill)) topics.set(skill, { skill, requirementIndex });
      if (topics.size === 3) return [...topics.values()];
    }
  }
  return [...topics.values()];
}

const officialCourseHosts = new Set([
  "www.deeplearning.ai",
  "deeplearning.ai",
  "learn.deeplearning.ai",
]);
export function isReviewedDeepLearningCourse(course: LearningCourse) {
  const url = new URL(course.url);
  return (
    course.providerId === "deeplearning-ai" &&
    !course.source.isDemo &&
    course.availability === "available" &&
    url.protocol === "https:" &&
    !url.username &&
    !url.password &&
    !url.port &&
    officialCourseHosts.has(url.hostname)
  );
}

// Each path pairs a reviewed catalog entry with the publisher's matching enrollment page.
const courseraEnrollmentByCoursePath = new Map([
  ["/courses/ai-for-everyone", "https://www.coursera.org/learn/ai-for-everyone"],
  [
    "/courses/ai-prompting-for-everyone",
    "https://www.coursera.org/learn/ai-prompting-for-everyone",
  ],
  [
    "/courses/generative-ai-for-everyone",
    "https://www.coursera.org/learn/generative-ai-for-everyone",
  ],
  [
    "/specializations/data-analytics",
    "https://www.coursera.org/professional-certificates/data-analytics",
  ],
  [
    "/specializations/data-engineering",
    "https://www.coursera.org/professional-certificates/data-engineering",
  ],
  [
    "/specializations/generative-ai-for-software-development",
    "https://www.coursera.org/professional-certificates/generative-ai-for-software-development",
  ],
  [
    "/specializations/machine-learning",
    "https://www.coursera.org/specializations/machine-learning-introduction",
  ],
  [
    pytorchCourse.path,
    "https://www.coursera.org/professional-certificates/pytorch-for-deep-learning",
  ],
]);

export function courseraEnrollmentHref(course: LearningCourse) {
  if (!isReviewedDeepLearningCourse(course)) return undefined;
  const url = new URL(course.url);
  if (url.hostname !== "www.deeplearning.ai" || url.search || url.hash) return undefined;
  return courseraEnrollmentByCoursePath.get(url.pathname.replace(/\/$/, ""));
}

export function requirementMatchesCourseTopic(
  requirement: Pick<RoleRequirement, "text">,
  key: string,
) {
  const topic = requirementCourseTopics.find((entry) => entry.key === key);
  return Boolean(topic && matchesRequirement(requirement, topic));
}

export function courseMatchesRequirement(
  course: LearningCourse,
  requirement: RoleRequirement,
  key: string,
) {
  const topic = requirementCourseTopics.find((entry) => entry.key === key);
  return !!topic && matchesRequirement(requirement, topic) && matchesTopicCourse(course, topic);
}

export function reviewedCourseForTopic(course: LearningCourse, key: string) {
  const topic = requirementCourseTopics.find((entry) => entry.key === key);
  return !!topic && matchesTopicCourse(course, topic);
}

export function requirementCourseTeachingSkill(key: string) {
  const topic = requirementCourseTopics.find((entry) => entry.key === key);
  return topic && "lessonSkill" in topic ? topic.lessonSkill : undefined;
}

function reviewedTopicPath(course: LearningCourse) {
  if (!isReviewedDeepLearningCourse(course)) return;
  const url = new URL(course.url);
  if (url.hostname === "www.deeplearning.ai" && !url.search && !url.hash)
    return url.pathname.replace(/\/$/, "");
}

function matchesTopicCourse(course: LearningCourse, topic: RequirementCourseTopic) {
  return reviewedTopicPath(course) === topic.path;
}

export function reviewedCourseTopics(course: LearningCourse) {
  const path = reviewedTopicPath(course);
  return requirementCourseTopics.filter((topic) => path === topic.path).map((topic) => topic.key);
}

export function reviewedCourseMatchesTopicText(course: LearningCourse, text: string) {
  return reviewedCourseTopics(course).some((key) => requirementMatchesCourseTopic({ text }, key));
}

export async function loadRequirementCourses(
  catalog: Pick<CourseCatalog, "list">,
  matches: ReturnType<typeof requirementCourseMatches>,
  signal: AbortSignal,
) {
  return Promise.all(
    matches.map(async ({ topic, requirementIndex }) => {
      try {
        const page = await catalog.list({ q: topic.query }, signal);
        const course = page.data.find((entry) => matchesTopicCourse(entry, topic));
        return { key: topic.key, requirementIndex, course };
      } catch {
        return { key: topic.key, requirementIndex, course: undefined };
      }
    }),
  );
}

export const studyCoursePreviewLimit = 20;

export async function roleCourses(
  courses: Pick<CourseCatalog, "list">,
  skill: string,
  signal: AbortSignal,
  limit = 2,
) {
  const resources = new Map<string, LearningCourse>();
  let cursor: string | undefined;
  for (let pageIndex = 0; pageIndex < 2; pageIndex++) {
    let page: CoursePage;
    try {
      signal.throwIfAborted();
      page = await courses.list({ skill, ...(cursor ? { cursor } : {}) }, signal);
    } catch (error) {
      if (!resources.size) throw error;
      break;
    }
    for (const course of page.data) {
      if (course.skills.includes(skill) && isReviewedDeepLearningCourse(course))
        resources.set(course.id, course);
      if (resources.size === limit) return [...resources.values()];
    }
    if (!page.nextCursor) break;
    cursor = page.nextCursor;
  }
  return [...resources.values()];
}

export async function loadRoleCourses(
  catalog: Pick<CourseCatalog, "list">,
  topics: readonly { skill: string }[],
  signal: AbortSignal,
  limit = 2,
) {
  return Promise.all(
    topics.map(async ({ skill }) => {
      try {
        return { skill, courses: await roleCourses(catalog, skill, signal, limit), failed: false };
      } catch {
        return { skill, courses: [], failed: true };
      }
    }),
  );
}
