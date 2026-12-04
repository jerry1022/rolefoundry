import { normalizeSkillTerm, type SkillDictionary } from "./model";

export type SkillMatcher = (text: string, limit: number) => string[];

/** Very short names ("R", "Go") match ordinary prose too often to use unattended. */
const minimumTermLength = 3;
const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Finds reviewed dictionary skills named in free text. Only unambiguous, active canonical
 * IDs are returned, so consumers never create an unmapped-skill reference.
 */
export function canonicalSkillResolver(dictionary: SkillDictionary) {
  const byId = new Map(dictionary.skills.map((skill) => [skill.id, skill]));
  return (id: string): string | null => {
    const seen = new Set<string>();
    let current = byId.get(id);
    while (current?.status === "merged") {
      if (seen.has(current.id) || !current.redirectTo) return null;
      seen.add(current.id);
      current = byId.get(current.redirectTo);
    }
    return current?.status === "active" ? current.id : null;
  };
}

export function skillMatcher(dictionary: SkillDictionary): SkillMatcher {
  const canonical = canonicalSkillResolver(dictionary);
  const owners = new Map<string, Set<string>>();
  const add = (term: string, id: string) => {
    const key = normalizeSkillTerm(term),
      resolved = canonical(id);
    if (!resolved || key.length < minimumTermLength) return;
    owners.set(key, (owners.get(key) ?? new Set()).add(resolved));
  };
  for (const skill of dictionary.skills) {
    add(skill.nameEn, skill.id);
    add(skill.nameZhTw, skill.id);
  }
  for (const alias of dictionary.aliases) add(alias.alias, alias.skillId);
  const patterns = [...owners]
    .filter(([, ids]) => ids.size === 1)
    // Longer terms first, so "machine learning" is preferred over "learning".
    .sort(([a], [b]) => b.length - a.length)
    .map(([term, ids]) => ({
      id: [...ids][0],
      pattern: new RegExp(`(?<![\\p{L}\\p{N}])${escape(term)}(?![\\p{L}\\p{N}])`, "u"),
    }));
  return (text, limit) => {
    const normalized = normalizeSkillTerm(text),
      found: string[] = [];
    for (const { id, pattern } of patterns) {
      if (found.length >= limit) break;
      if (!found.includes(id) && pattern.test(normalized)) found.push(id);
    }
    return found;
  };
}
