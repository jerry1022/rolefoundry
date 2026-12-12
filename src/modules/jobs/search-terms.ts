import { englishSearchTopic } from "../skills/search-topics";
import aliases from "./location-aliases.json";
import { querySchema, type JobQuery } from "./model";

const locations = new Map(
  aliases.flatMap(([name, ...variants]) =>
    [name, ...variants].map((value) => [value.toLowerCase(), name] as const),
  ),
);
const modes = new Map<string, NonNullable<JobQuery["workplace"]>>([
  ...["remote", "遠端", "遠距", "遠端工作", "远程", "リモート", "リモートワーク"].map(
    (text) => [text, "Remote"] as const,
  ),
  ...["hybrid", "混合辦公", "混合工作", "ハイブリッド"].map((text) => [text, "Hybrid"] as const),
  ...["on-site", "onsite", "到班", "オンサイト"].map((text) => [text, "On-site"] as const),
]);
const internships = new Set([
  "intern",
  "internship",
  "實習",
  "實習生",
  "实习",
  "インターン",
  "インターンシップ",
]);

/** Only suggest whole, space-delimited terms. Never overwrite a chosen filter. */
export function searchTermsAsFilters(query: JobQuery): JobQuery | undefined {
  if (!query.q) return;
  const terms = query.q.split(" ");
  const remaining: string[] = [];
  let location: string | undefined;
  let workplace: JobQuery["workplace"];
  let intern = false;
  for (let i = 0; i < terms.length; i++) {
    const term = terms[i];
    const mode = modes.get(term);
    if (mode) {
      if (workplace || (query.workplace && query.workplace !== mode)) return;
      workplace = mode;
    } else if (internships.has(term)) {
      if (intern || (query.level && query.level !== "Intern")) return;
      intern = true;
    } else {
      let city: string | undefined;
      // Use the longest known location phrase, e.g. "United States of America".
      for (let n = Math.min(4, terms.length - i); n > 0; n--) {
        const phrase = terms.slice(i, i + n).join(" ");
        if (phrase === "us") continue;
        city = locations.get(phrase);
        if (city) {
          i += n - 1;
          break;
        }
      }
      if (!city) remaining.push(term);
      else {
        if (location || (query.location && locations.get(query.location.toLowerCase()) !== city))
          return;
        location = city;
      }
    }
  }
  if (!location && !workplace && !intern) return;
  const keywords = remaining.join(" ");
  const adjusted = querySchema.safeParse({
    ...query,
    q: englishSearchTopic(keywords) ?? (keywords || undefined),
    location: query.location ?? location,
    workplace: query.workplace ?? workplace,
    level: intern ? "Intern" : query.level,
    cursor: undefined,
  });
  return adjusted.success ? adjusted.data : undefined;
}
