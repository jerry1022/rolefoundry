// Experience requirements can overlap. Seven years including two as a lead
// requires at least seven years in total, neither two nor nine.
const yearsPattern = /\b(\d{1,2})\+?(?:\s*(?:[-–—/]|to)\s*(\d{1,2})\+?)?\s*(?:years?|yrs?)\b/gi;
const alternativeThreshold =
  /\bor\s+(?:(?:at least|with|another)\s+)?\d{1,2}\+?\s*(?:years?|yrs?)\b/i;
const alternativeQualification =
  /\bor\s+(?:(?:a|an|your)\s+)?(?:ph\.?d|doctorate|bachelor|master|degree|equivalent (?:work )?experience)\b/i;
const upperBound =
  /(?:\b(?:up to|at most|less than|fewer than|under|within|past|last|maximum of|at max)|[<≤]=?)\s*$/i;
const optional = /\b(?:preferred|ideally|optional|nice[- ]to[- ]have|a plus|bonus)\b/i;

export function experienceYears(texts: readonly string[]): number | null {
  let floor: number | null = null;
  for (const text of texts) {
    const matches = [...text.matchAll(yearsPattern)];
    if (!matches.length) continue;
    // Do not turn different education/experience pathways into a hard cutoff.
    if (
      alternativeThreshold.test(text) ||
      alternativeQualification.test(text.slice(matches[0].index))
    )
      return null;
    for (const match of matches) {
      const before = text.slice(0, match.index);
      const after = text.slice(match.index + match[0].length);
      const years = Number(match[1]);
      const upper = Number(match[2]);
      if (
        years > 30 ||
        (match[2] && (upper < years || upper > 30)) ||
        /\d[.,]$/.test(before) ||
        upperBound.test(before) ||
        /^\s*(?:old|ago|of age|or less|or fewer|maximum|degree|program)\b/i.test(after) ||
        optional.test(before.split(/[,;:.]/).at(-1) ?? "") ||
        optional.test(after.split(/[,;:.]|\band\b/i)[0])
      )
        continue;
      floor = Math.max(floor ?? 0, years);
    }
  }
  return floor;
}

type ExperienceInput = {
  conditions: { experienceYears: number | null };
  requirements: readonly { text: string; priority: string }[];
};

export function experienceReferences(requirements: ExperienceInput["requirements"]) {
  return requirements.flatMap(({ text, priority }, index) =>
    priority === "mandatory" && text.match(yearsPattern) ? [index] : [],
  );
}

/** Read-only correction for older catalog versions. Only reconsider a field
 * equal to the old extractor's smallest figure. Keep missing and independently
 * specified values intact. Never modify a stored job or historical report. */
export function experienceFloor(job: ExperienceInput) {
  const stated = job.conditions.experienceYears;
  if (stated === null) return null;
  const texts = job.requirements.filter((r) => r.priority === "mandatory").map((r) => r.text);
  let legacy = Infinity;
  for (const text of texts) {
    for (const item of text.matchAll(/\b(\d{1,2})\+?\s*(?:-\s*\d{1,2}\s*)?years?\b/gi)) {
      const years = Number(item[1]);
      if (years <= 30) legacy = Math.min(legacy, years);
    }
  }
  return legacy === stated ? experienceYears(texts) : stated;
}
