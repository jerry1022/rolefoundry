import type { PublishedJob } from "./model";
import { hasUsablePublicSource, headlineEmployerCheck } from "./source-checks";
import { maxComparedRoles } from "./comparison";

type DemandRow = {
  skill: string;
  count: number;
  examples: { job: PublishedJob; index: number }[];
};

/** Describe only the public results already loaded. Each role contributes at most once per skill. */
export function searchSkills(loaded: PublishedJob[], now: number) {
  const rows = new Map<string, DemandRow>();
  const jobs = new Map<string, PublishedJob>();
  for (const job of loaded) {
    if (
      jobs.has(job.id) ||
      job.sources.some((s) => s.isDemo) ||
      !hasUsablePublicSource(job, now) ||
      headlineEmployerCheck(job.sources)?.status === "not-listed"
    )
      continue;
    jobs.set(job.id, job);
    const seen = new Set<string>();
    for (const [index, item] of job.requirements.entries()) {
      if (item.priority !== "mandatory") continue;
      for (const skill of item.skills) {
        if (seen.has(skill)) continue;
        seen.add(skill);
        const row: DemandRow = rows.get(skill) ?? { skill, count: 0, examples: [] };
        row.count++;
        if (row.examples.length < maxComparedRoles) row.examples.push({ job, index });
        rows.set(skill, row);
      }
    }
  }
  const ranked = [...rows.values()].sort(
    (a, b) => b.count - a.count || a.skill.localeCompare(b.skill),
  );
  return {
    total: jobs.size,
    eligible: [...jobs.values()],
    choices: ranked,
    rows: ranked.slice(0, 5),
  };
}
