import type { SkillDictionary } from "../skills/model";
import type { RequirementEvidence } from "./planner";
import { preparationSkillMatcher } from "./preparation-skills";

export type ExampleRequirement = Pick<RequirementEvidence, "text" | "priority" | "skillIds">;
export const maxExampleLines = 12;
export const maxExampleCharacters = 6000;
export function resumeExampleLines(input: string) {
  return [
    ...new Set(
      input
        .split(/\r\n?|\n/)
        .map((line) => line.trim())
        .filter(Boolean),
    ),
  ];
}

export function taggedResumeExamples(input: string, dictionary: SkillDictionary) {
  if (!input.trim() || input.length > maxExampleCharacters) return [];
  const lines = resumeExampleLines(input);
  if (lines.length > maxExampleLines) return [];
  const match = preparationSkillMatcher(dictionary);
  return lines.map((text, index) => ({ text, index, skills: match(text, 20) }));
}

/** Show overlaps, never add an unconfirmed example to a resume fact or a packet. */
export function compareResumeExamples<T extends ExampleRequirement>(
  input: string,
  requirements: readonly T[],
  dictionary: SkillDictionary,
) {
  const examples = taggedResumeExamples(input, dictionary);
  if (!examples.length) return [];
  return requirements.map((requirement, position) => ({
    position,
    requirement,
    options: examples
      .map(({ text, index, skills }) => ({
        text,
        index,
        overlap: requirement.skillIds.filter((id) => skills.includes(id)),
      }))
      .sort((a, b) => b.overlap.length - a.overlap.length || a.index - b.index),
  }));
}
