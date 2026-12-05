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

/** Preserve all published text; refuse oversized input instead of silently losing requirements. */
export function preparationFromJob(
  job: PublishedJob,
  locale: PacketInput["locale"],
): PacketInput | null {
  const unknown = "Not supplied by the source";
  const requirements = [...job.requirements].sort(
    (a, b) => Number(b.priority === "mandatory") - Number(a.priority === "mandatory"),
  );
  const description = [
    ...requirements.map(
      (r) => `${r.priority === "mandatory" ? "Mandatory" : "Preferred"}: ${r.text}`,
    ),
    `Summary: ${job.summary}`,
    ...job.responsibilities.map((r) => `Responsibility: ${r}`),
    `Location: ${job.location ?? unknown}`,
    `Workplace: ${job.workplace ?? unknown}`,
    `Level: ${job.level ?? unknown}`,
    `Salary: ${job.salary ? `${job.salary.currency} ${job.salary.min ?? "unknown"}–${job.salary.max ?? "unknown"} / ${job.salary.interval}` : unknown}`,
    `Work authorization: ${job.conditions.workAuthorization ?? unknown}`,
    `Education: ${job.conditions.education ?? unknown}`,
    `Experience: ${job.conditions.experienceYears === null ? unknown : `${job.conditions.experienceYears} years stated by the source`}`,
    `RoleFoundry reference: /roles/${job.id}/ (version ${job.version})`,
    ...job.sources.map((s) => `Original source: ${s.url}`),
  ].join("\n");
  const result = packetInputSchema.safeParse({
    title: job.title,
    company: job.company,
    description,
    resumeVersionId: null,
    locale,
  });
  return result.success ? result.data : null;
}
