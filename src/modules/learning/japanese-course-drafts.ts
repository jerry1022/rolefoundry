import type { LearningCourse } from "./model";

// Drafts of RoleFoundry's editorial text for exact, publicly published catalog versions.
const completionCriteria =
  "テストに使った入力、観察した結果、見つかった制約を一つ残してください。この実践は自己申告で記録するもので、提供元の認定とは別です。";

export const preparedJapaneseCourses = [
  {
    courseId: "fbcb2703-4c36-46d1-bbe3-5b6b9e7b394e",
    versionId: "4ec03c07-d1b5-44e9-90a7-dd5f2a8bc850",
    title: "Retrieval Augmented Generation (RAG)",
    url: "https://www.deeplearning.ai/courses/retrieval-augmented-generation",
    summary: "検索の知識を生かし、回答の根拠を追跡できる文書アシスタントを作ります。",
    practicePrompt:
      "小規模な文書アシスタントを作り、10件の質問で必要な出典をどの程度拾えるか確かめます。",
  },
  {
    courseId: "ef43a21e-4632-4a95-b330-ad5d6233e0b3",
    versionId: "c30d6181-1782-4e75-af04-e0e696848551",
    title: "Evaluating AI Agents",
    url: "https://www.deeplearning.ai/courses/evaluating-ai-agents",
    summary: "評価項目を決め、AIエージェントの挙動を体系的に確かめながら改善します。",
    practicePrompt:
      "エージェントの処理を一つ選んでテストを5件作り、2種類のプロンプトで合格率を比較します。",
  },
  {
    courseId: "abf21b76-c474-4887-9d93-40628d95cbfb",
    versionId: "d6487583-3e30-4b79-8fdf-83a4a5e92b90",
    title: "Data Analytics",
    url: "https://www.deeplearning.ai/specializations/data-analytics",
    summary:
      "実務で使われる分析ツールとAIを使い、データから知見を得て意思決定や課題解決につなげる基礎を学びます。",
    practicePrompt:
      "業務上の問いを一つ選び、クエリとグラフで答えを示し、分析の限界を一つ明記します。",
  },
  {
    courseId: "5e0205d3-368d-49d2-8dcd-fd02b410892f",
    versionId: "c34a6941-26f2-41e7-8e27-eb8c1af5b80d",
    title: "AI Python for Beginners",
    url: "https://www.deeplearning.ai/courses/ai-python-for-beginners",
    summary: "AIの支援を受けながらPythonの基礎を学び、身近な作業の自動化に応用します。",
    practicePrompt: "繰り返し行うファイル操作を一つ自動化し、1週間で何分短縮できたかを記録します。",
  },
  {
    courseId: "cdc3cd81-3c4f-4419-9123-e7054156826b",
    versionId: "4cfc2bf6-beb5-48ef-bfe2-0bc308e752c3",
    title: "Generative AI for Everyone",
    url: "https://www.deeplearning.ai/courses/generative-ai-for-everyone",
    summary: "さまざまな職種で生成AIを活用する場面と、責任を持って取り入れるための手順を学びます。",
    practicePrompt:
      "コンテンツ制作の手順を考え、確認用チェックリストを作り、運用上の制約を記録します。",
  },
  {
    courseId: "75e7b546-9e77-4e9e-b690-dd2def503cd9",
    versionId: "18466173-e603-4554-88d7-3555161856c9",
    title: "ChatGPT Prompt Engineering for Developers",
    url: "https://www.deeplearning.ai/courses/chatgpt-prompt-eng",
    summary: "再現できるプロンプト設計の手順を組み立て、実際の用途で試します。",
    practicePrompt:
      "同じ10件の例を使って3種類のプロンプトを比較し、うまくいかなかったケースを記録します。",
  },
];

export type PreparedJapaneseCourse = (typeof preparedJapaneseCourses)[number];

export function preparedJapaneseCourseDraft(
  prepared: PreparedJapaneseCourse,
  course: Pick<
    LearningCourse,
    "id" | "versionId" | "title" | "url" | "providerId" | "availability" | "source"
  >,
) {
  if (
    prepared.courseId !== course.id ||
    prepared.versionId !== course.versionId ||
    prepared.title !== course.title ||
    prepared.url !== course.url ||
    course.providerId !== "deeplearning-ai" ||
    course.source.isDemo ||
    course.availability !== "available"
  )
    return null;
  return { summary: prepared.summary, practicePrompt: prepared.practicePrompt, completionCriteria };
}
