import { localizedJobText, type JobQuery, type PublishedJob } from "./model";
import type { CatalogRepository } from "./ports";
import { parseEmployerPosting, employerPostingUrl } from "./employer-posting";
import {
  hasRecentSourceValidation,
  hasUsablePublicSource,
  headlineEmployerCheck,
  preferredOpeningSource,
} from "./source-checks";

export type CompanyOpening = Pick<
  PublishedJob,
  "id" | "versionId" | "title" | "company" | "location" | "workplace" | "publishedAt"
> & {
  translatedTitle?: string;
  recent: boolean;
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

function summarize(job: PublishedJob, now: number): CompanyOpening | null {
  if (
    !hasUsablePublicSource(job, now) ||
    job.sources.some((source) => source.isDemo) ||
    headlineEmployerCheck(job.sources)?.status === "not-listed" ||
    !(Date.parse(job.publishedAt) <= now)
  )
    return null;
  const zh = localizedJobText(job, "zh-TW");
  const recent = hasRecentSourceValidation(job.sources, now);
  const source = preferredOpeningSource(job.sources, now);
  const posting = !recent && parseEmployerPosting(source.url);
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
    id: job.id,
    versionId: job.versionId,
    required,
    company: job.company,
    title: job.title,
    ...(zh.lang === "zh-Hant" && { translatedTitle: zh.title }),
    location: job.location,
    workplace: job.workplace,
    publishedAt: job.publishedAt,
    salaryDisclosed: !!job.salary,
    recent,
    ...(posting &&
      employerPostingUrl(posting) === source.url && {
        direct: { id: source.id, url: source.url, specialization: job.specialization },
      }),
  };
}

export async function loadCompanyDirectory(
  catalog: Pick<CatalogRepository, "list">,
  query: JobQuery,
  clock: () => number = Date.now,
): Promise<CompanyDirectory> {
  // Never mix revisions. A failed later request can still show a clearly labelled sample.
  const checkedAt = clock();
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
  const now = clock();
  return {
    checkedAt,
    openings: jobs.map((job) => summarize(job, now)).filter((item) => item !== null),
    partial,
  };
}
