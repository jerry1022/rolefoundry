/** Exact template prompts, shared by generation and local preflight. These are never removed automatically. */
export const letterTemplatePrompts = {
  en: [
    "[Add a truthful, specific example relevant to this role.]",
    "[Explain your interest in this team and verify every statement before sending.]",
    "[Your name]",
  ],
  "zh-TW": [
    "[補上與這份工作相關、真實且具體的例子。]",
    "[說明對團隊的興趣，寄出前逐項核對內容。]",
    "[姓名]",
  ],
  ja: [
    "[この職種に関連する、事実に基づく具体例を追記してください。]",
    "[チームへの志望理由を追記し、送信前に各記述を確認してください。]",
    "[氏名]",
  ],
} as const;
/** Finds only our known prompts, including repeats and mixed-language drafts; not a proofreading or fact check. */
export function letterPlaceholderCount(letter: string) {
  return Object.values(letterTemplatePrompts)
    .flat()
    .reduce((count, prompt) => count + letter.split(prompt).length - 1, 0);
}
