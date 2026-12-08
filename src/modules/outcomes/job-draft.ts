import { z } from "zod";
import type { PublishedJob } from "../jobs/model";
import { packetInputSchema, type PacketInput } from "./model";

/** Public IDs alone enter the link. Conflicting private-record links are never auto-opened. */
export function preparationJobId(search: string): string | null {
  const params = new URLSearchParams(search),
    values = params.getAll("job");
  if (values.length !== 1 || params.has("record") || params.has("application")) return null;
  const id = z.uuid().safeParse(values[0]);
  return id.success ? id.data.toLowerCase() : null;
}

/** Only one target can open a preparation offer. */
export function preparationApplicationId(search: string): string | null {
  if (search.length > 4096) return null;
  const params = new URLSearchParams(search),
    values = params.getAll("application");
  if (
    values.length !== 1 ||
    params.has("job") ||
    params.has("record") ||
    params.has("fromApplication")
  )
    return null;
  const id = z.uuid().safeParse(values[0]);
  return id.success ? id.data.toLowerCase() : null;
}

/** A tracked catalog return must carry both the application and its published job. */
export function preparationTrackerTarget(search: string) {
  if (search.length > 4096) return null;
  const params = new URLSearchParams(search);
  const ids = params.getAll("fromApplication");
  const jobId = preparationJobId(search);
  if (ids.length !== 1 || !jobId) return null;
  const id = z.uuid().safeParse(ids[0]);
  return id.success ? { id: id.data.toLowerCase(), jobId } : null;
}

function requirementLines(requirements: PublishedJob["requirements"]) {
  return [...requirements]
    .sort((a, b) => Number(b.priority === "mandatory") - Number(a.priority === "mandatory"))
    .map((r) => `${r.priority === "mandatory" ? "Mandatory" : "Preferred"}: ${r.text}`);
}

function roleFacts(job: PublishedJob) {
  const unknown = "Not supplied by the source";
  return [
    `Location: ${job.location ?? unknown}`,
    `Workplace: ${job.workplace ?? unknown}`,
    `Level: ${job.level ?? unknown}`,
    `Salary: ${job.salary ? `${job.salary.currency} ${job.salary.min ?? "unknown"}–${job.salary.max ?? "unknown"} / ${job.salary.interval}` : unknown}`,
    `Work authorization: ${job.conditions.workAuthorization ?? unknown}`,
    `Education: ${job.conditions.education ?? unknown}`,
    `Experience: ${job.conditions.experienceYears === null ? unknown : `${job.conditions.experienceYears} years stated by the source`}`,
    `RoleFoundry reference: /roles/${job.id}/ (version ${job.version})`,
  ];
}

function preparationInput(job: PublishedJob, locale: PacketInput["locale"], description: string[]) {
  const result = packetInputSchema.safeParse({
    title: job.title,
    company: job.company,
    description: description.join("\n"),
    resumeVersionId: null,
    locale,
  });
  return result.success ? result.data : null;
}

/** Preserve all published text; refuse oversized input instead of silently losing requirements. */
export function preparationFromJob(job: PublishedJob, locale: PacketInput["locale"]) {
  return preparationInput(job, locale, [
    ...requirementLines(job.requirements),
    `Summary: ${job.summary}`,
    ...job.responsibilities.map((r) => `Responsibility: ${r}`),
    ...roleFacts(job),
    ...job.sources.map((s) => `Original source: ${s.url}`),
  ]);
}

/** A deliberate subset keeps requirement wording, role constraints and a public reference. */
export function preparationFromSelectedRequirements(
  job: PublishedJob,
  locale: PacketInput["locale"],
  indexes: readonly number[],
) {
  const selected = new Set(indexes);
  const requirements = job.requirements.filter((_, index) => selected.has(index));
  if (!requirements.length || requirements.length !== selected.size) return null;
  const source = job.sources.find((source) => !source.isDemo) ?? job.sources[0];
  return preparationInput(job, locale, [
    "Scope: selected published requirements. Review the full posting before applying.",
    ...requirementLines(requirements),
    ...roleFacts(job),
    ...(source ? [`Original source: ${source.url}`] : []),
  ]);
}
