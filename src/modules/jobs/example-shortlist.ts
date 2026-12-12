import { maxComparedRoles } from "./comparison";
import type { PublishedJob } from "./model";
import { hasRecentSourceValidation } from "./source-checks";

/** Input is the same deduplicated, public set used by searchSkills. Never infer ability from missing tags. */
export function rankedExampleRoles(
  eligible: PublishedJob[],
  selected: ReadonlySet<string>,
  now: number,
) {
  if (!selected.size) return [];
  const choices = eligible.flatMap((job) => {
    const tags = new Map<string, number>();
    const untagged: number[] = [];
    for (const [index, row] of job.requirements.entries()) {
      if (row.priority !== "mandatory") continue;
      if (!row.skills.length) untagged.push(index);
      for (const skill of row.skills) if (!tags.has(skill)) tags.set(skill, index);
    }
    const matches = [...tags.keys()].filter((id) => selected.has(id));
    if (!matches.length) return [];
    const remaining = [...tags.keys()].filter((id) => !selected.has(id));
    return [
      {
        job,
        matches,
        remaining,
        untagged,
        exampleIndex: tags.get(matches[0])!,
        reviewIndex: tags.get(remaining[0]),
        recent: hasRecentSourceValidation(job.sources, now),
      },
    ];
  });
  return choices.sort(
    (a, b) => b.matches.length - a.matches.length || Number(b.recent) - Number(a.recent),
  );
}

export function exampleShortlist(
  eligible: PublishedJob[],
  selected: ReadonlySet<string>,
  now: number,
) {
  return rankedExampleRoles(eligible, selected, now).slice(0, maxComparedRoles);
}
