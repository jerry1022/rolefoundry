import { classify, experienceYears, inferLevel } from "./classify";
import { htmlBlocks } from "./html";
import { crawlLimits, type CrawlContext, type CrawledPosting, type CrawlListing } from "./model";
import { describe, hasChoiceQualifier } from "./sections";
import { skillMatcher, type SkillMatcher } from "./skills";

/** The existing import input shape: `{records: [{externalId, url, state, fields}]}`. */
export interface ImportRecord {
  externalId: string;
  url: string;
  state: "active" | "closed";
  fields: Record<string, unknown>;
}

export interface CrawlSummary {
  listed: number;
  aiRelated: number;
  closures: number;
  /** Closures withheld because the share of missing postings looked like a provider fault. */
  closuresWithheld: number;
  emitted: number;
  deferred: number;
}

function hostAllowed(url: string, hosts: readonly string[]) {
  try {
    return hosts.includes(new URL(url).hostname);
  } catch {
    return false;
  }
}

/**
 * Maps one AI-related posting into permitted import fields. Unknown values are left out
 * (absent keeps reviewed curation), never guessed.
 */
export function postingFields(
  posting: CrawledPosting,
  context: CrawlContext,
  matchSkills: SkillMatcher,
): Record<string, unknown> | null {
  const sections = describe(htmlBlocks(posting.descriptionHtml)),
    // Only role sections count as AI context; company boilerplate ("About <lab>") does not.
    roleText = [
      sections.summary ?? "",
      ...sections.responsibilities,
      ...sections.requirements,
      ...sections.preferred,
    ].join("\n"),
    kind = classify(posting.title, roleText, sections.responsibilities);
  if (!kind) return null;
  const requirements = [
      ...sections.requirements.map((text) => ({ text, priority: "mandatory" as const })),
      ...sections.preferred.map((text) => ({ text, priority: "preferred" as const })),
    ]
      .slice(0, crawlLimits.requirements)
      .map((item) => ({
        ...item,
        skills: hasChoiceQualifier(item.text)
          ? []
          : matchSkills(item.text, crawlLimits.skillsPerRequirement),
      })),
    years = experienceYears(sections.requirements),
    level = inferLevel(posting.title),
    company = posting.company ?? context.company;
  const fields: Record<string, unknown> = {
    title: posting.title,
    track: kind.track,
    specialization: kind.specialization,
  };
  if (company) fields.company = company;
  if (posting.location) fields.location = posting.location;
  if (posting.workplace) fields.workplace = posting.workplace;
  if (level) fields.level = level;
  if (posting.salary) fields.salary = posting.salary;
  if (sections.summary) fields.summary = sections.summary;
  if (sections.responsibilities.length) fields.responsibilities = sections.responsibilities;
  if (requirements.length) fields.requirements = requirements;
  if (years !== null) fields.conditions = { experienceYears: years };
  for (const key of Object.keys(fields))
    if (!context.permittedFields.includes(key)) delete fields[key];
  return fields;
}

/**
 * Turns a complete provider listing into at most one batch of import records.
 * Order: closures, then postings this source has never sealed, then the rest by least recent
 * observation, so a board larger than one batch rotates through consecutive runs.
 */
export function crawlEnvelope(
  listing: CrawlListing,
  context: CrawlContext,
): { records: ImportRecord[]; summary: CrawlSummary } {
  const matchSkills = skillMatcher(context.dictionary),
    seen = new Set<string>(),
    active: ImportRecord[] = [];
  for (const posting of listing.postings) {
    if (seen.has(posting.externalId)) continue;
    seen.add(posting.externalId);
    if (!hostAllowed(posting.url, context.allowedHosts)) continue;
    const fields = postingFields(posting, context, matchSkills);
    if (fields)
      active.push({ externalId: posting.externalId, url: posting.url, state: "active", fields });
  }
  // Closure needs a complete, non-empty listing: an empty or partial reply proves nothing.
  const missing =
      context.closeMissing && context.allowClosure && listing.complete && seen.size > 0
        ? context.known.filter((known) => !seen.has(known.externalId))
        : [],
    suspicious =
      missing.length > crawlLimits.closureFloor &&
      missing.length > context.known.length * crawlLimits.closureShare,
    closures: ImportRecord[] = suspicious
      ? []
      : missing.map((known) => ({
          externalId: known.externalId,
          url: known.url,
          state: "closed",
          fields: {},
        }));
  // Ranked by last sealed observation, not by linkage, so rows still awaiting review rotate too.
  const staleness = new Map(context.sealed.map((externalId, index) => [externalId, index]));
  const ordered = [
    ...closures,
    ...active
      .map((record, index) => ({ record, rank: staleness.get(record.externalId) ?? -1, index }))
      .sort((a, b) => a.rank - b.rank || a.index - b.index)
      .map(({ record }) => record),
  ];
  const records: ImportRecord[] = [];
  let bytes = '{"records":[]}'.length;
  for (const record of ordered) {
    if (records.length >= crawlLimits.records) break;
    const size = new TextEncoder().encode(JSON.stringify(record)).length + 1;
    if (bytes + size > crawlLimits.envelopeBytes) break;
    records.push(record);
    bytes += size;
  }
  return {
    records,
    summary: {
      listed: seen.size,
      aiRelated: active.length,
      closures: closures.length,
      closuresWithheld: suspicious ? missing.length : 0,
      emitted: records.length,
      deferred: ordered.length - records.length,
    },
  };
}
