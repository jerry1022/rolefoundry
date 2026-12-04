import "server-only";
import { publicCatalogContext } from "./server";
import { publicRolePreview } from "./preview";
export async function homeRolePreviews() {
  const page = await publicCatalogContext().list({ limit: 12 });
  return page.data
    .filter(
      (job) =>
        job.sources.some((s) => !s.isDemo) &&
        (!job.expiresAt || Date.parse(job.expiresAt) > Date.now()),
    )
    .slice(0, 6)
    .map(publicRolePreview);
}
