// Offer a fixed English search term only for a complete, recognized topic.
// Never infer a translation for an employer, a person's name or free-form text.
const topics: readonly [string, ...string[]][] = [
  ["machine learning", "機器學習", "機械学習", "机器学习", "機器學習工程師", "機械学習エンジニア"],
  ["deep learning", "深度學習", "深層学習", "ディープラーニング", "深度学习"],
  [
    "data engineering",
    "資料工程",
    "資料工程師",
    "數據工程",
    "數據工程師",
    "データエンジニア",
    "データエンジニアリング",
  ],
  [
    "data analytics",
    "資料分析",
    "資料分析師",
    "數據分析",
    "數據分析師",
    "データ分析",
    "データアナリスト",
  ],
  [
    "data science",
    "資料科學",
    "資料科學家",
    "數據科學",
    "數據科學家",
    "データサイエンス",
    "データサイエンティスト",
  ],
  [
    "prompt",
    "提示詞",
    "提示工程",
    "提示詞工程",
    "提示詞設計",
    "プロンプト",
    "プロンプト設計",
    "プロンプトエンジニアリング",
  ],
  [
    "agent",
    "智慧代理",
    "智能代理",
    "代理式AI",
    "AI代理",
    "AI代理人",
    "AI代理程式",
    "AI智能體",
    "AIエージェント",
    "エージェント",
    "智能体",
  ],
  ["agent evaluation", "代理評估", "AI代理評估", "エージェント評価"],
  ["evaluation", "評估", "AI評估", "模型評估", "AI評価", "モデル評価", "模型評測", "模型評価"],
  ["automation", "自動化", "流程自動化", "工作流程自動化", "ワークフロー自動化", "業務自動化"],
  [
    "RAG",
    "檢索增強生成",
    "檢索增強式生成",
    "搜尋增強生成",
    "検索拡張生成",
    "検索増強生成",
    "检索增强生成",
  ],
  ["retrieval", "檢索", "検索", "資訊檢索", "情報検索"],
  ["embedding", "嵌入模型", "向量嵌入", "埋め込み", "埋め込みモデル"],
  ["vector database", "向量資料庫", "向量數據庫", "ベクトルデータベース", "ベクトルDB"],
  ["generative AI", "生成式AI", "生成AI", "生成式人工智慧", "生成式人工智能", "生成系AI"],
  ["LLM", "大型語言模型", "大語言模型", "大規模言語モデル", "大语言模型"],
  ["multimodal", "多模態", "マルチモーダル"],
  ["inference", "推論", "モデル推論", "模型推論"],
  ["database", "資料庫", "數據庫", "データベース"],
  ["software", "軟體開發", "軟體工程", "軟體工程師", "ソフトウェア開発", "ソフトウェアエンジニア"],
  ["product", "產品", "產品經理", "產品管理", "プロダクト", "プロダクトマネージャー"],
  ["AI", "人工智慧", "人工智能", "人工知能"],
];
const normalize = (word: string) => word.normalize("NFKC").toLowerCase().replace(/\s+/gu, "");
const aliases = new Map(
  topics.flatMap(([target, ...terms]) => terms.map((term) => [normalize(term), target] as const)),
);
export function englishSearchTopic(input?: string) {
  if (!input || input.length > 200) return;
  return aliases.get(normalize(input));
}
