import type { Locale } from "@/lib/i18n";
import type { JobQuery, PublishedJob } from "./model";
import {
  discoverableOpening,
  hasRecentSourceValidation,
  preferredOpeningSource,
} from "./source-checks";
import { experienceFloor, experienceReferences } from "./experience";
import { locationMatches } from "./location";
import { employerCount } from "./city-guide";
import { loadCatalogWindow, type DirectoryCatalog } from "./company-directory";

export const earlyGroups = ["intern", "entry", "years"] as const;
export type EarlyGroup = (typeof earlyGroups)[number];
export function earlyGuideHref(locale: Locale) {
  return "/jobs/early-career/" + (locale === "en" ? "" : locale.toLowerCase() + "/");
}
export function earlyQuery(level?: "Entry" | "Intern"): JobQuery {
  return {
    q: "",
    sort: "newest",
    freshness: "recent-validation",
    limit: 20,
    ...(level && { level }),
  };
}
const student =
  /\b(?:students?|enrol(?:l?ed|l?ment)|graduate|graduation|bachelor|master|ph\.?d|degree|university|college|pursuing)\b|在學|在学|在籍|大學|大学|學位|学位|畢業|卒業|碩士|修士|博士/iu;
// Preserve the posting's wording, including optional durations. Avoid pay per
// hour, general experience lengths and other numbers in the same requirement.
const duration =
  /\b(?:duration|available for|commit to|internship (?:lasts|runs|is))\b.{0,90}\b(?:weeks?|months?|per week)\b|\b(?:hours?|days?)\)? (?:a|per|each) week\b|每週|週\d+日/iu;
const technical =
  /\b(?:programming|algorithms?|data structures?|software development|statistical analysis)\b|程式設計|演算法|プログラミング|アルゴリズム/iu;
const seniorTitle =
  /\b(?:senior|sr|staff|principal|head|lead|director|vp|chief|manager)\b|資深|主管|シニア|リード/iu;
export function earlyOpenings(jobs: PublishedJob[], now: number) {
  return jobs.flatMap((job) => {
    if (!discoverableOpening(job, now) || !hasRecentSourceValidation(job.sources, now)) return [];
    const years = experienceFloor(job);
    const references = experienceReferences(job.requirements);
    let group: EarlyGroup;
    if (job.level === "Intern") group = "intern";
    else if (job.level === "Entry") group = "entry";
    else if (!job.level && years !== null && years <= 2 && !seniorTitle.test(job.title))
      group = "years";
    else return [];
    const source = preferredOpeningSource(job.sources, now);
    const employer = hasRecentSourceValidation([source], now, true);
    const checkedAt = employer ? source.employerCheck?.checkedAt : source.lastValidatedAt;
    if (!checkedAt) return [];
    const education =
      job.conditions.education ??
      job.requirements.find((r) => r.priority === "mandatory" && student.test(r.text))?.text;
    const commitment =
      group === "intern"
        ? job.requirements
            .flatMap(({ text }) => text.split(/(?<=[.!?。！？])\s+|\n/u))
            .find((sentence) => duration.test(sentence))
        : undefined;
    let focus = job.requirements.findIndex(
      (r) => r.priority === "mandatory" && r.skills.length > 0,
    );
    if (focus < 0)
      focus = job.requirements.findIndex(
        (r) => r.priority === "mandatory" && technical.test(r.text) && !student.test(r.text),
      );
    const { id, versionId, title, company, location } = job;
    return [
      {
        id,
        versionId,
        title,
        company,
        location,
        group,
        years,
        employer,
        checkedAt,
        zhTitle: job.translations?.["zh-TW"]?.title,
        education,
        commitment,
        authorization: job.conditions.workAuthorization,
        excerpt: references.length
          ? { index: references[0], text: job.requirements[references[0]].text }
          : null,
        focus,
        url: source.url,
      },
    ];
  });
}
export type EarlyOpening = ReturnType<typeof earlyOpenings>[number];
export function earlyMatches(openings: EarlyOpening[], place: string, employerOnly: boolean) {
  const term = place.trim();
  return openings.filter(
    (row) =>
      (!employerOnly || row.employer) && (!term || locationMatches(row.location ?? "", term)),
  );
}

export async function loadEarlyGuide(catalog: Pick<DirectoryCatalog, "list">, clock = Date.now) {
  try {
    const { jobs, partial } = await loadCatalogWindow(catalog, earlyQuery());
    const openings = earlyOpenings(jobs, clock());
    return {
      openings,
      partial,
      unavailable: false,
      indexable: !partial && employerCount(openings) >= 2,
    };
  } catch {
    return { openings: [], partial: true, unavailable: true, indexable: false };
  }
}
