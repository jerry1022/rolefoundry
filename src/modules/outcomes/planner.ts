import { requirementExcerpts } from "./requirement-excerpts";
import { letterTemplatePrompts } from "./letter";
import type { ResumeVersion } from "../resume/model";
import type { SkillDictionary } from "../skills/model";
import { preparationSkillMatcher } from "./preparation-skills";
import { canonicalSkillResolver } from "../skills/match-terms";
import { packetInputSchema, type PacketInput } from "./model";

export type RequirementEvidence = {
  text: string;
  start: number;
  end: number;
  skillIds: string[];
  factIds: string[];
  priority: "mandatory" | "preferred" | null;
};
/** A text-matching preparation aid. It never grades ability or changes a resume. */
export function preparePacket(
  raw: PacketInput,
  resume: ResumeVersion | null,
  dictionary: SkillDictionary,
) {
  const input = packetInputSchema.parse(raw);
  if ((resume?.id ?? null) !== input.resumeVersionId) throw Error("Resume version mismatch");
  const match = preparationSkillMatcher(dictionary);
  const canonical = canonicalSkillResolver(dictionary);
  const facts = (resume?.content.facts ?? []).filter((fact) => fact.kind !== "contact");
  const completedSkills = new Set(
    facts
      .filter((fact) => fact.state === "completed")
      .flatMap((fact) => fact.skillIds.map(canonical)),
  );
  const requirements: RequirementEvidence[] = [];
  const { excerpts, omittedLines } = requirementExcerpts(input.description);
  for (const excerpt of excerpts) {
    const skillIds = match(excerpt.text, 20);
    requirements.push({
      ...excerpt,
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
      letterTemplatePrompts.en[0],
      `${letterTemplatePrompts.en[1]}\n\n${letterTemplatePrompts.en[2]}`,
    ],
    "zh-TW": [
      `招募團隊您好：\n\n我對 ${target} 有興趣。`,
      "以下是我已確認履歷中可能相關的原文摘錄：",
      letterTemplatePrompts["zh-TW"][0],
      `${letterTemplatePrompts["zh-TW"][1]}\n\n${letterTemplatePrompts["zh-TW"][2]}`,
    ],
    ja: [
      `採用ご担当者様\n\n${target} に関心があります。`,
      "確認済みの職務経歴書から、関連する可能性のある記述を引用します。",
      letterTemplatePrompts.ja[0],
      `${letterTemplatePrompts.ja[1]}\n\n${letterTemplatePrompts.ja[2]}`,
    ],
  }[input.locale];
  return {
    requirements,
    relevantFacts,
    completedSkillIds: [...new Set(requirements.flatMap(({ skillIds }) => skillIds))].filter((id) =>
      completedSkills.has(id),
    ),
    omittedLines,
    suggestedFactOrder: relevantFacts.map((fact) => fact.id),
    draftLetter: `${copy[0]}\n\n${completed.length ? `${copy[1]}\n\n${quotes}` : copy[2]}\n\n${copy[3]}`,
  };
}
