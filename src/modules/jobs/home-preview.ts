import "server-only";
import { publicCatalogContext } from "./server";
import { recentRolePreviews } from "./preview";
export async function homeRolePreviews() {
  const jobs = await publicCatalogContext().recent(12);
  return recentRolePreviews(jobs, Date.now());
}
