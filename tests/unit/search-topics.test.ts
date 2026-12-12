import { expect, it } from "vitest";
import { englishSearchTopic } from "../../src/modules/skills/search-topics";

it.each([
  ["機器學習", "machine learning"],
  ["機械学習", "machine learning"],
  ["ＡＩ 代理人", "agent"],
  ["ﾌﾟﾛﾝﾌﾟﾄ", "prompt"],
  ["データエンジニア", "data engineering"],
  ["資料工程師", "data engineering"],
  ["検索拡張生成", "RAG"],
  ["大型語言模型", "LLM"],
])("maps a complete topic %s to an explicit suggestion", (input, expected) => {
  expect(englishSearchTopic(input)).toBe(expected);
});

it.each([
  "",
  "機器學習股份有限公司",
  "提示詞 Taipei",
  "agent",
  "私人內容",
  "toString",
  "x".repeat(201),
])("leaves free text and existing English searches alone", (input) =>
  expect(englishSearchTopic(input)).toBeUndefined(),
);
