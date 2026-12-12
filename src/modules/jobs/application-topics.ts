import { normalizeRequirementText } from "../skills/requirement-text";

/** Index mentions in published requirements. Never derive dates or candidate eligibility. */
const mentions = {
  deadlines:
    /\b(?:application deadlines?|apply (?:by|before)|applications? (?:must be (?:submitted|received)|clos(?:e|es|ing))|cohort deadlines?|closing date|deadline for (?:applications?|applying)|listed deadlines?)\b|申請截止|應徵期限|投遞截止|応募(?:締|期限)|エントリー締|募集期限/i,
  studies:
    /\b(?:enroll?(?:ed|ment)|graduat(?:ion|ing) (?:date|by|in|is|from)|expected graduation|students? (?:status|visa)|(?:exchange|current|full[- ]time|international) students?)\b|在學|在校生|應屆|畢業(?:時間|日期|年度)|在学|在籍|卒業(?:予定|見込)|新卒/i,
  permit:
    /\b(?:work (?:permits?|authori[sz]ation|visas?(?! (?:card|payment|api|network))|sponsorship)|work eligibility|right to work|(?:authori[sz]ed|eligible) to work|visas?(?! (?:card|payment|api|network))|(?:immigration|employer) sponsorship|needing sponsorship|relocation)\b|工作(?:許可|簽證|資格)|簽證|就労(?:資格|許可|ビザ)|ビザ|在留資格/i,
  schedule:
    /\b(?:on[- ]?site(?! (?:interview|interviews|visit|visits))|in[- ]office|(?:days?|hours?)(?: \(\d+ hours?\))? (?:a|each|per|every) (?:week|month)|hours? weekly|(?:regular|frequent|international|domestic) travel|travel (?:to|up to|required|regularly)|(?:rotating|night|weekend) shifts?|on[- ]call)\b|每[週周].{0,12}(?:天|小時)|到班|駐點|出差|輪班|出社|出勤|出張|週.{0,7}(?:日|時間)/i,
  languages:
    /\b(?:fluen(?:t|cy|tly)|proficien(?:t|cy)|conversational|communication|speak(?:ing)?|written|spoken|native|working knowledge|bilingual|business[- ]level|command|ability to communicate|language skills|strong)\b[^.\n]{0,52}\b(?:english|japanese|mandarin|chinese|korean|german|french|hindi|spanish)\b|\b(?:english|japanese|mandarin|chinese|korean|german|french|hindi|spanish)\b[^.\n]{0,28}\b(?:fluency|proficiency|communication|language skills|speaking|skills|level|is required)\b|\b(?:jlpt|toeic|toefl|ielts)\b|英文|中文|日文|韓文|英語|日本語|中国語|韓国語|普通話|華語/i,
  cap: /\b(?:at most|no more than|less than|up to|maximum of|fewer than) \d+\+? (?:years?|months?) (?:of )?(?:[\w-]+ ){0,4}(?:experience|work|employment)\b|(?:工作經驗|年資|実務経験).{0,6}(?:未滿|以內|以下|未満|以内)/i,
} as const;
export type ApplicationTopic = keyof typeof mentions;

const topics = Object.keys(mentions) as ApplicationTopic[];
export function applicationTopics(text: string) {
  const value = normalizeRequirementText(text).replace(/https?:\/\/\S+/gi, " ");
  return topics.filter((topic) => mentions[topic].test(value));
}

/** Scan the full input, including lines outside the shorter skill-matching preview. */
export function applicationDescriptionLines(description: string) {
  const rows = [];
  for (const line of description.matchAll(/[^\r\n]+/gu)) {
    const text = line[0].trim();
    if (!text) continue;
    const topics = applicationTopics(text);
    if (topics.length) rows.push({ text, index: line.index + line[0].indexOf(text), topics });
  }
  return rows;
}

/** Show context near the selected keyword while keeping raw UTF-16 selection offsets. */
export function applicationContext(
  line: ReturnType<typeof applicationDescriptionLines>[number],
  topic: ApplicationTopic | null,
) {
  const { text, index } = line;
  const full = { text, start: index, end: index + text.length };
  if (text.length <= 500) return full;
  // Preserve offsets when masking URLs. If only NFKC matches, retain the original line.
  const masked = text.replace(/https?:\/\/\S+/gi, (value) => " ".repeat(value.length));
  const first = (topic ? [topic] : line.topics)
    .flatMap((key) => {
      const match = mentions[key].exec(masked);
      return match ? [match] : [];
    })
    .sort((a, b) => a.index - b.index)[0];
  if (!first) return full;
  const before = [...text.slice(0, first.index)].slice(-160).join("");
  const start = first.index - before.length;
  const excerpt = before + [...text.slice(first.index)].slice(0, 300).join("");
  return { text: excerpt, start: index + start, end: index + start + excerpt.length };
}

/** Match only the published mandatory rows. Keep original indices for deep links. */
export function mandatoryApplicationMentions(
  requirements: readonly { priority: string; text: string }[],
) {
  return requirements.flatMap(({ priority, text }, index) => {
    if (priority !== "mandatory") return [];
    const found = applicationTopics(text);
    return found.length ? [{ index, text, topics: found }] : [];
  });
}
