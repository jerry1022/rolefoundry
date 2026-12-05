import "server-only";
import { publicCatalogContext } from "./server";
import { publicRolePreview } from "./preview";
export async function homeRolePreviews() {
  const jobs = await publicCatalogContext().recent(6);
  const now = Date.now();
  return jobs
    .filter(
      (job) =>
        job.sources.some((s) => !s.isDemo) && (!job.expiresAt || Date.parse(job.expiresAt) > now),
    )
    .slice(0, 6)
    .map((job) => publicRolePreview(job, now));
}
