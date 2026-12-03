import type { InterviewLocale, QuestionId, InterviewSession } from "./model";
import { variantPrompts } from "./question-variants";
/** Versioned engineering practice prompts. No uncalibrated ability scores are assigned. */
export const interviewVersion = "engineering-v1";
export const skillForQuestion: Record<QuestionId, string> = {
  project: "product",
  retrieval: "rag",
  evaluation: "evaluation",
  safety: "agents",
  collaboration: "product",
};
const prompts: Record<InterviewLocale, Record<QuestionId, [string, string]>> = {
  en: {
    project: [
      "Describe an AI application you worked on or would build. What problem does it solve, and how would you measure success?",
      "What did you personally contribute, or what would you implement first? Give one concrete example.",
    ],
    retrieval: [
      "A retrieval augmented generation app returns plausible answers with incorrect citations. How would you investigate and improve it?",
      "Which experiment would distinguish a retrieval failure from a generation failure? Describe your baseline and expected evidence.",
    ],
    evaluation: [
      "How would you evaluate a change to an LLM application before releasing it? Discuss test cases, metrics and tradeoffs.",
      "Describe one failure case and the test you would add to prevent a regression.",
    ],
    safety: [
      "An AI agent can read documents and call external tools. How would you protect private data and prevent unintended actions?",
      "A document tells the agent to ignore its instructions and send data elsewhere. Walk through the controls you would test.",
    ],
    collaboration: [
      "Describe a disagreement about a technical decision. How did you communicate the tradeoffs and reach a decision? You may use a hypothetical example if clearly labeled.",
      "What evidence changed the decision, and what would you do differently next time?",
    ],
  },
  "zh-TW": {
    project: [
      "介紹一個你做過或想打造的 AI 應用。它解決什麼問題？你會如何衡量成效？",
      "你親自貢獻了什麼，或會先實作哪一部分？請舉一個具體例子。",
    ],
    retrieval: [
      "RAG 應用產生看似合理但引用錯誤的答案。你會如何調查與改善？",
      "你會設計什麼實驗，區分檢索失敗和生成失敗？請說明基準與預期證據。",
    ],
    evaluation: [
      "在發布 LLM 應用的改動前，你會如何評估效果？請討論測試案例、指標與取捨。",
      "請描述一個失敗案例，以及你會新增什麼測試來防止回歸。",
    ],
    safety: [
      "AI agent 能讀取文件並呼叫外部工具。你會如何保護私人資料，避免非預期操作？",
      "如果文件要求 agent 忽略指令並外傳資料，你會測試哪些防護措施？",
    ],
    collaboration: [
      "描述一次技術決策上的分歧。你如何溝通取捨並達成決定？也可以使用明確標示的假設案例。",
      "什麼證據影響了決定？下次你會如何改進？",
    ],
  },
  ja: {
    project: [
      "開発した、または開発したい AI アプリを説明してください。どの課題を解決し、成果をどう測りますか？",
      "自分が担当した部分、または最初に実装する部分を具体例で説明してください。",
    ],
    retrieval: [
      "RAG アプリがもっともらしい回答と誤った引用を返します。どのように原因を調べ、改善しますか？",
      "検索と生成の失敗を切り分ける実験を説明してください。比較基準と期待する証拠は何ですか？",
    ],
    evaluation: [
      "LLM アプリの変更を公開する前にどう評価しますか？テストケース、指標、トレードオフを説明してください。",
      "失敗例を一つ挙げ、再発防止のために追加するテストを説明してください。",
    ],
    safety: [
      "文書の閲覧と外部ツールの実行ができる AI エージェントで、個人情報や意図しない操作をどう防ぎますか？",
      "文書が指示の無視とデータの外部送信を要求した場合、どの防御策をテストしますか？",
    ],
    collaboration: [
      "技術的な判断で意見が分かれた経験を説明してください。どうトレードオフを伝え、決定しましたか？仮定の例は明記してください。",
      "どの証拠が判断に影響しましたか？次回は何を改善しますか？",
    ],
  },
};
export function questions(locale: InterviewLocale, form: 0 | 1 | 2 = 0) {
  const selected = form === 0 ? prompts[locale] : variantPrompts[locale][form];
  return Object.entries(selected).map(([id, [prompt, followup]]) => ({
    id: id as QuestionId,
    prompt,
    followup,
    skill: skillForQuestion[id as QuestionId],
  }));
}
/** Prefer the immutable session snapshot. Legacy sessions retain the original form. */
export function sessionQuestions(session: InterviewSession) {
  const snapshot =
    session.question_set.length === 5
      ? session.question_set
      : questions(session.locale, session.question_form as 0 | 1 | 2);
  return snapshot.map((question) => ({
    ...question,
    prompt: session.custom_questions[question.id]?.prompt ?? question.prompt,
    followup: session.coaching[question.id]?.prompt ?? question.followup,
  }));
}
export function promptFor(locale: InterviewLocale, ref: string) {
  const followup = ref.endsWith("-followup");
  const item = questions(locale).find((q) => q.id === ref.replace(/-followup$/, ""));
  return item ? (followup ? item.followup : item.prompt) : null;
}
