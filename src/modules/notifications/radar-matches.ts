import { z } from "zod";
import { publishedJobSchema } from "../jobs/model";
import { radarPreferencesSchema, shortlistJobs } from "../outcomes/radar";

const searchProof = z.object({
  id: z.uuid(),
  since: z.iso.datetime({ offset: true }),
  fingerprint: z.string().regex(/^[a-f0-9]{32}$/),
});

export const radarDigestSnapshot = z.object({
  at: z.iso.datetime({ offset: true }),
  owners: z
    .array(
      z.object({
        ownerId: z.uuid(),
        revision: z.number().int().positive(),
        seen: z.array(z.uuid()),
        searches: z
          .array(searchProof.extend({ preferences: z.unknown() }))
          .min(1)
          .max(8),
      }),
    )
    .max(12),
  jobs: z.array(z.object({ job: publishedJobSchema, key: z.string().min(1) })).max(500),
});

export function radarDigestMatches(snapshot: z.infer<typeof radarDigestSnapshot>) {
  const now = Date.parse(snapshot.at);
  const byJob = new Map(snapshot.jobs.map(({ job, key }) => [job.id, key]));
  return snapshot.owners.map(({ ownerId, revision, searches, seen }) => {
    const alreadyDelivered = new Set(seen);
    const matches = new Map<
      string,
      {
        jobId: string;
        versionId: string;
        key: string;
        searches: z.infer<typeof searchProof>[];
      }
    >();
    const available = snapshot.jobs
      .map(({ job }) => job)
      .filter(({ id }) => !alreadyDelivered.has(id));
    for (const { preferences, ...proof } of searches) {
      const rules = radarPreferencesSchema.safeParse(preferences);
      if (!rules.success) continue;
      const since = Date.parse(proof.since);
      const eligible = available.filter((job) => {
        const posted = Date.parse(job.publishedAt);
        return posted >= since && posted <= now;
      });
      for (const { job } of shortlistJobs(eligible, rules.data, now)) {
        const current = matches.get(job.id);
        if (current) current.searches.push(proof);
        else
          matches.set(job.id, {
            jobId: job.id,
            versionId: job.versionId,
            key: byJob.get(job.id)!,
            searches: [proof],
          });
      }
    }
    const ordered = snapshot.jobs.filter(({ job }) => matches.has(job.id)).slice(0, 100);
    return { ownerId, revision, matches: ordered.map(({ job }) => matches.get(job.id)!) };
  });
}
