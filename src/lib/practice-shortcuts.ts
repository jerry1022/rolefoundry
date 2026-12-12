import {
  courseWorkSampleIds,
  courseWorkSamplePageHref,
} from "@/modules/learning/course-work-samples";
import { workSampleCopy } from "./course-work-sample-copy";
import { workshops } from "./requirement-workshops";

const topics: Record<string, string> = {
  "sql-analytics": "SQL join 資料分析 分析 データ分析",
  "feature-validation": "spec driven development acceptance tests product 產品驗收 規格 受け入れテスト 仕様",
  "python-csv": "Python CSV 試算表 表計算",
  "pytorch-classifier": "PyTorch 影像分類 画像分類",
  "advanced-rag-pipeline": "RAG retrieval 檢索 検索",
  "agent-evaluation": "agent 評估 エージェント 評価",
  "validate-llm-output": "pydantic JSON schema 結構化輸出 構造化出力",
  "prompt-benchmark": "prompt engineering 提示詞 提示工程 プロンプト",
  "ai-product-pilot": "AI product PM 產品決策 プロダクト",
  "llm-regression-testing": "LLM regression 回歸測試 回帰テスト",
  "data-engineering": "pipeline 資料工程 データエンジニアリング",
  "recommendation-systems": "ranking recommender hit rate 推薦系統 命中率 レコメンド",
  "production-ml-monitoring": "monitoring drift 監控 監視",
  vllm: "inference vLLM 推論",
};
export const practiceShortcuts = [
  ...courseWorkSampleIds.map((id) => ({
    href: courseWorkSamplePageHref(id),
    label: workSampleCopy[id].title,
    keywords: topics[id],
  })),
  ...Object.entries(workshops).flatMap(([id, item]) =>
    item
      ? [
          {
            href: item.path,
            label: item.label,
            keywords: topics[id],
          },
        ]
      : [],
  ),
];
