import type { CareerPathId } from "./specializations";

// Search vocabulary only. Keep titles separate from the canonical job taxonomy,
// matching aliases, and any claim about the availability of a particular role.
type Titles = Record<"en" | "zh-TW" | "ja", readonly [string, string]>;
export const roleSearchTitles = {
  "ai-llm-applications": {
    en: ["AI Application Engineer", "LLM Engineer"],
    "zh-TW": ["AI 應用工程師", "大型語言模型工程師"],
    ja: ["AIアプリケーションエンジニア", "LLMエンジニア"],
  },
  "machine-learning": {
    en: ["Machine Learning Engineer", "Applied Scientist"],
    "zh-TW": ["機器學習工程師", "應用科學家"],
    ja: ["機械学習エンジニア", "応用研究員"],
  },
  "data-analytics-science": {
    en: ["Data Analyst", "Data Scientist"],
    "zh-TW": ["資料分析師", "資料科學家"],
    ja: ["データアナリスト", "データサイエンティスト"],
  },
  "data-engineering": {
    en: ["Data Engineer", "Analytics Engineer"],
    "zh-TW": ["資料工程師", "數據平台工程師"],
    ja: ["データエンジニア", "データ基盤エンジニア"],
  },
  "mlops-platform": {
    en: ["MLOps Engineer", "ML Platform Engineer"],
    "zh-TW": ["MLOps 工程師", "機器學習平台工程師"],
    ja: ["MLOpsエンジニア", "機械学習基盤エンジニア"],
  },
  "computer-vision-edge": {
    en: ["Computer Vision Engineer", "Edge AI Engineer"],
    "zh-TW": ["電腦視覺工程師", "邊緣 AI 工程師"],
    ja: ["画像認識エンジニア", "エッジAIエンジニア"],
  },
  "ai-product-consulting": {
    en: ["AI Product Manager", "AI Solutions Consultant"],
    "zh-TW": ["AI 產品經理", "AI 解決方案顧問"],
    ja: ["AIプロダクトマネージャー", "AIコンサルタント"],
  },
  "ai-automation-operations": {
    en: ["AI Automation Engineer", "Workflow Automation Specialist"],
    "zh-TW": ["AI 自動化工程師", "流程自動化專員"],
    ja: ["AI自動化エンジニア", "業務自動化エンジニア"],
  },
  "ai-research": {
    en: ["AI Research Scientist", "Research Engineer"],
    "zh-TW": ["人工智慧研究員", "AI 研究工程師"],
    ja: ["AI研究員", "リサーチエンジニア"],
  },
  "ai-design-content": {
    en: ["AI Product Designer", "Generative AI Artist"],
    "zh-TW": ["AI 產品設計師", "生成式 AI 美術設計師"],
    ja: ["AIプロダクトデザイナー", "生成AIクリエイター"],
  },
} as const satisfies Record<CareerPathId, Titles>;
