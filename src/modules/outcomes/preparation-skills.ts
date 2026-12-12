import { normalizeRequirementText } from "../skills/requirement-text";
import type { SkillDictionary } from "../skills/model";
import { skillMatcher, type SkillMatcher } from "../skills/match-terms";

/** Preserve reviewed terms first, then try Latin skill names adjacent to Chinese or Japanese text. */
export function preparationSkillMatcher(dictionary: SkillDictionary): SkillMatcher {
  const match = skillMatcher(dictionary);
  return (value, limit) => {
    const direct = match(value, limit);
    if (direct.length >= limit) return direct;
    const spaced = normalizeRequirementText(value)
      .replace(/([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])(?=[A-Za-z])/gu, "$1 ")
      .replace(/([A-Za-z])(?=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])/gu, "$1 ");
    if (spaced === value) return direct;
    return [...new Set([...direct, ...match(spaced, limit)])].slice(0, limit);
  };
}
