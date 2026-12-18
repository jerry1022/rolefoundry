import { localizedJobText, type JobQuery, type PublishedJob } from "./model";
import type { CompanyCandidate } from "./company-snapshot";
import type { CatalogRepository } from "./ports";
import { parseEmployerPosting, employerPostingUrl } from "./employer-posting";
import {
  hasRecentSourceValidation,
  headlineEmployerCheck,
  discoverableOpening,
  preferredOpeningSource,
} from "./source-checks";

export type CompanyOpening = Pick<
  PublishedJob,
  "id" | "versionId" | "title" | "company" | "location" | "workplace" | "publishedAt"
> & {
  translatedTitle?: string;
  recent: boolean;
  employerConfirmed?: boolean;
  employerCheck?: PublishedJob["sources"][number]["employerCheck"];
  direct?: {
    id: string;
    url: string;
    specialization: PublishedJob["specialization"];
  };
  salaryDisclosed: boolean;
  required: { skill: string; index: number; en?: string; zh?: string }[];
};

export type CompanyDirectory = {
  checkedAt: number;
  openings: CompanyOpening[];
  partial: boolean;
};

export function companyKey(input: string) {
  return input.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
}

export function groupCompanies(openings: readonly CompanyOpening[]) {
  // Preserve newest-first ordering within each employer and across first appearances.
  const groups = new Map<string, CompanyOpening[]>();
  for (const opening of openings) {
    const key = companyKey(opening.company);
    const group = groups.get(key);
    if (group) group.push(opening);
    else groups.set(key, [opening]);
  }
  return Array.from(groups, ([key, roles]) => ({ key, roles }));
}

export function companySkills(openings: readonly CompanyOpening[]) {
  type Row = CompanyOpening["required"][number] & {
    count: number;
    examples: Map<string, { role: CompanyOpening; index: number }>;
  };
  const rows = new Map<string, Row>();
  for (const role of openings) {
    const key = companyKey(role.company);
    for (const tag of role.required) {
      const row = rows.get(tag.skill) ?? { ...tag, count: 0, examples: new Map() };
      row.count++;
      if (!row.examples.has(key)) row.examples.set(key, { role, index: tag.index });
      rows.set(tag.skill, row);
    }
  }
  return Array.from(rows.values()).sort(
    (a, b) =>
      b.examples.size - a.examples.size ||
      b.count - a.count ||
      (a.skill < b.skill ? -1 : a.skill > b.skill ? 1 : 0),
  );
}

export function summarizeOpening(job: PublishedJob, now: number): CompanyOpening | null {
  return summarizeCandidate(companyCandidate(job), now);
}

export function companyCandidate(job: PublishedJob): CompanyCandidate {
  const zh = localizedJobText(job, "zh-TW");
  const required: CompanyOpening["required"] = [];
  const skills = new Set<string>();
  for (const [index, item] of job.requirements.entries()) {
    if (item.priority !== "mandatory") continue;
    for (const skill of item.skills) {
      if (skills.has(skill)) continue;
      skills.add(skill);
      required.push({
        skill,
        index,
        en: item.skillLabels[skill],
        zh: item.skillLabelsZhTw?.[skill],
      });
    }
  }
  return {
    ...job,
    required,
    salaryDisclosed: !!job.salary,
    ...(zh.lang === "zh-Hant" && { translatedTitle: zh.title }),
  };
}

function summarizeCandidate(job: CompanyCandidate, now: number): CompanyOpening | null {
  if (!discoverableOpening(job, now)) return null;
  const recent = hasRecentSourceValidation(job.sources, now);
  const source = preferredOpeningSource(job.sources, now);
  const posting = !recent && parseEmployerPosting(source.url);
  return {
    id: job.id,
    versionId: job.versionId,
    required: job.required,
    company: job.company,
    title: job.title,
    ...(job.translatedTitle && { translatedTitle: job.translatedTitle }),
    location: job.location,
    workplace: job.workplace,
    publishedAt: job.publishedAt,
    salaryDisclosed: job.salaryDisclosed,
    recent,
    employerCheck: headlineEmployerCheck(job.sources),
    ...(recent && hasRecentSourceValidation(job.sources, now, true) && { employerConfirmed: true }),
    ...(posting &&
      employerPostingUrl(posting) === source.url && {
        direct: { id: source.id, url: source.url, specialization: job.specialization },
      }),
  };
}

export type DirectoryCatalog = Pick<CatalogRepository, "list" | "directory">;

export async function directorySnapshot(
  catalog: DirectoryCatalog,
  skill: string | undefined,
  clock: () => number,
) {
  // Deployments without the projection continue to use revision-checked public pages.
  if (!catalog.directory) return null;
  try {
    const snapshot = await catalog.directory(skill);
    if (!snapshot) return null;
    const now = clock();
    return {
      partial: snapshot.partial,
      openings: snapshot.data
        .map((job) => summarizeCandidate(job, now))
        .filter((job) => job !== null),
    };
  } catch {
    return null;
  }
}

export async function loadCompanyDirectory(
  catalog: DirectoryCatalog,
  query: JobQuery,
  clock: () => number = Date.now,
): Promise<CompanyDirectory> {
  // Never mix revisions. A failed later request can still show a clearly labelled sample.
  const checkedAt = clock();
  // The projection handles unfiltered browsing and a single mandatory skill.
  // Any additional search constraint must go through the full search engine.
  const { q, requiredSkill, sort: _sort, limit: _limit, cursor: _ignored, ...extra } = query;
  if (!q && !Object.values(extra).some((value) => value !== undefined)) {
    const snapshot = await directorySnapshot(catalog, requiredSkill, clock);
    if (snapshot) return { checkedAt, ...snapshot };
  }
  const { jobs, partial } = await loadCatalogWindow(catalog, query);
  const now = clock();
  return {
    checkedAt,
    openings: jobs.map((job) => summarizeOpening(job, now)).filter((item) => item !== null),
    partial,
  };
}

/** Fetch at most six public pages from one revision, without repeating a role or cursor. */
export async function loadCatalogWindow(catalog: Pick<DirectoryCatalog, "list">, query: JobQuery) {
  const seen = new Set<string>();
  const cursors = new Set<string>();
  const jobs: PublishedJob[] = [];
  let cursor: string | undefined, revision: number | undefined;
  let partial = true;
  const { cursor: _cursor, ...filters } = query;
  for (let page = 0; page < 6; page++) {
    try {
      const result = await catalog.list({
        ...filters,
        sort: "newest",
        limit: 50,
        ...(cursor && { cursor }),
      });
      if (revision !== undefined && result.revision !== revision) break;
      revision = result.revision;
      for (const job of result.data) {
        if (seen.has(job.id)) continue;
        seen.add(job.id);
        jobs.push(job);
      }
      if (!result.nextCursor) {
        partial = false;
        break;
      }
      if (cursors.has(result.nextCursor)) break;
      cursor = result.nextCursor;
      cursors.add(cursor);
    } catch (error) {
      if (!page) throw error;
      break;
    }
  }
  return { jobs, partial };
}
