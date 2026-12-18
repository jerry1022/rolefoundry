import { querySchema, type JobQuery } from "./model";
export const exampleSearchAnchor = "my-examples";
export const exampleSearchHref = `/jobs/#${exampleSearchAnchor}`;
export const jobSearchFields = [
  "q",
  "track",
  "requiredSkill",
  "preferredSkill",
  "specialization",
  "workplace",
  "location",
  "level",
  "sort",
  "freshness",
  "salaryDisclosure",
  "workAuthorizationDisclosure",
] as const;
type Parameters = URLSearchParams | Record<string, string | string[] | undefined>;
/** Only public catalog filters enter a search recipe; private state and pagination never do. */
export function jobSearchQuery(params: Parameters): JobQuery | null {
  const input: Record<string, string> = {};
  for (const field of jobSearchFields) {
    const value =
      params instanceof URLSearchParams
        ? params.getAll(field).length > 1
          ? params.getAll(field)
          : (params.get(field) ?? undefined)
        : params[field];
    if (Array.isArray(value)) return null;
    if (value !== undefined && value !== "") input[field] = value;
  }
  const result = querySchema.safeParse(input);
  return result.success ? result.data : null;
}
export function jobSearchHref(input: JobQuery) {
  const query = querySchema.parse(input),
    params = new URLSearchParams();
  for (const field of jobSearchFields) if (query[field]) params.set(field, query[field]);
  return "/jobs/" + (params.size ? "?" + params.toString() : "");
}
export function jobFeedHref(filters: JobQuery) {
  return jobSearchHref({ ...filters, sort: "newest" }).replace(/^\/jobs\//, "/jobs/feed.xml");
}
export function jobSearchLocation(location?: string | null) {
  const parsed = querySchema.shape.location.safeParse(location ?? undefined);
  return parsed.success ? parsed.data || undefined : undefined;
}
export function requiredSkillJobsHref(skill: string, location?: string) {
  return jobSearchHref(
    querySchema.parse({ requiredSkill: skill, location: jobSearchLocation(location) }),
  );
}

const radarSearchFields = [
  "q",
  "track",
  "requiredSkill",
  "preferredSkill",
  "workplace",
  "location",
  "level",
  "freshness",
  "salaryDisclosure",
  "workAuthorizationDisclosure",
] as const;
export type RadarCatalogSearch = Pick<JobQuery, (typeof radarSearchFields)[number]>;

export function radarSearchHref(query: JobQuery) {
  const parsed = querySchema.parse(query);
  const params = new URLSearchParams({ from: "job-search" });
  for (const field of radarSearchFields) {
    if (parsed[field]) params.set(field, parsed[field]);
  }
  return params.size > 1 ? `/radar/?${params.toString()}` : null;
}

export const learningRadarSkills = ["rag", "evaluation", "sql", "product", "agents", "python"] as const;
export type LearningRadarSkill = (typeof learningRadarSkills)[number];

export function learningRadarSkill(value: string | null): LearningRadarSkill | undefined {
  return learningRadarSkills.find((skill) => skill === value);
}

export function learningRadarHref(skill: LearningRadarSkill) {
  return `/radar/?from=learning&requiredSkill=${skill}`;
}

export const learningRadarTopics = {
  "data-pipelines": "data pipeline",
  "recommendation-systems": "recommendation systems",
  "model-monitoring": "model monitoring",
  "llm-evaluation": "llm evaluation",
  "structured-llm-outputs": "structured output",
  "rag-evaluation": "rag evaluation",
  "agent-evaluation": "agent evaluation",
  pytorch: "pytorch",
  "feature-validation": "spec-driven development",
  "python-files": "python",
  "sql-analytics": "sql analytics",
} as const;
export type LearningRadarTopic = keyof typeof learningRadarTopics;

export function learningRadarTopic(value: string | null): LearningRadarTopic | undefined {
  if (value && Object.hasOwn(learningRadarTopics, value)) return value as LearningRadarTopic;
}

export function learningRadarTopicHref(topic: LearningRadarTopic) {
  return `/radar/?from=learning&topic=${topic}`;
}

function learningRadarParams(search: string) {
  if (search.length > 4096) return undefined;
  const params = new URLSearchParams(search);
  if (params.size === 2 && params.get("from") === "learning") return params;
}

export function learningRadarSearchSkill(search: string) {
  return learningRadarSkill(learningRadarParams(search)?.get("requiredSkill") ?? null);
}

export function learningRadarSearchTopic(search: string) {
  return learningRadarTopic(learningRadarParams(search)?.get("topic") ?? null);
}

export function learningRadarSignInHref(value: LearningRadarSkill | LearningRadarTopic) {
  return `/account/?returnLearningRadar=${value}`;
}

export function radarCatalogSearch(search: string): RadarCatalogSearch | null {
  if (search.length > 4096) return null;
  const learningSkill = learningRadarSearchSkill(search);
  if (learningSkill) return { q: "", requiredSkill: learningSkill, freshness: "recent-validation" };
  const topic = learningRadarSearchTopic(search);
  if (topic) return { q: learningRadarTopics[topic], freshness: "recent-validation" };
  const params = new URLSearchParams(search);
  if (params.getAll("from").length !== 1 || params.get("from") !== "job-search") return null;
  const allowed = new URLSearchParams();
  for (const field of radarSearchFields) {
    const values = params.getAll(field);
    if (values.length > 1) return null;
    if (values[0]) allowed.set(field, values[0]);
  }
  if (!allowed.size) return null;
  const query = jobSearchQuery(allowed);
  if (!query) return null;
  const {
    q,
    track,
    requiredSkill,
    preferredSkill,
    workplace,
    location,
    level,
    freshness,
    salaryDisclosure,
    workAuthorizationDisclosure,
  } = query;
  return {
    q,
    track,
    requiredSkill,
    preferredSkill,
    workplace,
    location,
    level,
    freshness,
    salaryDisclosure,
    workAuthorizationDisclosure,
  };
}
