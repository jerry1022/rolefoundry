import type { ResumeVersion } from "../resume/model";
import type { SkillDictionary } from "../skills/model";
import { canonicalSkillResolver, skillMatcher } from "../skills/match-terms";
import { packetInputSchema, type PacketInput } from "./model";

export type RequirementEvidence = {
  text: string;
  start: number;
  end: number;
  skillIds: string[];
  factIds: string[];
};
/** A text-matching preparation aid. It never grades ability or changes a resume. */
export function preparePacket(
  raw: PacketInput,
  resume: ResumeVersion | null,
  dictionary: SkillDictionary,
) {
  const input = packetInputSchema.parse(raw);
  if ((resume?.id ?? null) !== input.resumeVersionId) throw Error("Resume version mismatch");
  const match = skillMatcher(dictionary);
  const canonical = canonicalSkillResolver(dictionary);
  const facts = (resume?.content.facts ?? []).filter((fact) => fact.kind !== "contact");
  const requirements: RequirementEvidence[] = [];
  // Preserve exact quoted lines and offsets; do not infer mandatory/optional priorities.
  const lines = input.description.matchAll(/[^\r\n]+/gu);
  let total = 0;
  for (const line of lines) {
    total++;
    if (requirements.length >= 20) continue;
    const trim = line[0].trim();
    if (!trim) continue;
    const start = line.index + line[0].indexOf(trim);
    const text = [...trim].slice(0, 500).join("");
    const skillIds = match(text, 20);
    requirements.push({
      text,
      start,
      end: start + text.length,
      skillIds,
      factIds: facts
        .filter((fact) => fact.skillIds.some((id) => skillIds.includes(canonical(id) ?? "")))
        .slice(0, 5)
        .map((fact) => fact.id),
    });
  }
  const relevantIds = new Set(requirements.flatMap((requirement) => requirement.factIds));
  const relevantFacts = facts.filter((fact) => relevantIds.has(fact.id));
  const completed = relevantFacts.filter((fact) => fact.state === "completed").slice(0, 3);
  const quotes = completed
    .map((fact) => `> ${[...fact.text].slice(0, 1000).join("").replace(/\r?\n/g, "\n> ")}`)
    .join("\n\n");
  const target = input.company ? `${input.title} · ${input.company}` : input.title;
  const copy = {
    en: [
      `Dear hiring team,\n\nI am interested in ${target}.`,
      "The following excerpts from my confirmed resume may be relevant:",
      "[Add a truthful, specific example relevant to this role.]",
      "[Explain your interest in this team and verify every statement before sending.]\n\n[Your name]",
    ],
    "zh-TW": [
      `招募團隊您好：\n\n我對 ${target} 有興趣。`,
      "以下是我已確認履歷中可能相關的原文摘錄：",
      "[補上與這份工作相關、真實且具體的例子。]",
      "[說明對團隊的興趣，寄出前逐項核對內容。]\n\n[姓名]",
    ],
    ja: [
      `採用ご担当者様\n\n${target} に関心があります。`,
      "確認済みの職務経歴書から、関連する可能性のある記述を引用します。",
      "[この職種に関連する、事実に基づく具体例を追記してください。]",
      "[チームへの志望理由を追記し、送信前に各記述を確認してください。]\n\n[氏名]",
    ],
  }[input.locale];
  return {
    requirements,
    relevantFacts,
    omittedLines: Math.max(0, total - requirements.length),
    suggestedFactOrder: relevantFacts.map((fact) => fact.id),
    draftLetter: `${copy[0]}\n\n${completed.length ? `${copy[1]}\n\n${quotes}` : copy[2]}\n\n${copy[3]}`,
  };
}
