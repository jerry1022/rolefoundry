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
/** Textarea selections use UTF-16 offsets. Match only our exact prompts, including
 * repeated and mixed-language prompts, without interpreting other bracketed text. */
function letterPlaceholders(letter: string) {
  const ranges: { start: number; end: number }[] = [];
  for (const prompt of Object.values(letterTemplatePrompts).flat()) {
    let start = letter.indexOf(prompt);
    while (start !== -1) {
      const end = start + prompt.length;
      ranges.push({ start, end });
      start = letter.indexOf(prompt, end);
    }
  }
  return ranges.sort((a, b) => a.start - b.start);
}

export function letterPlaceholderCount(letter: string) {
  return letterPlaceholders(letter).length;
}

export function nextLetterPlaceholder(letter: string, selectionEnd: number) {
  const ranges = letterPlaceholders(letter);
  return ranges.find(({ end }) => end > selectionEnd) ?? ranges[0] ?? null;
}
