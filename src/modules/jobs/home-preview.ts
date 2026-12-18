import "server-only";
import { homeSearchCounts, type HomeSearchCounts } from "./home-searches";
import { publicCatalogContext } from "./server";
import { recentRolePreviews } from "./preview";
export async function homeRolePreviews() {
  const jobs = await publicCatalogContext().recent(12);
  return recentRolePreviews(jobs, Date.now());
}

// One small anonymous summary per warm server. Never keep the directory or
// merge snapshots. Failed reads leave the three ordinary search links usable.
let lastCounts: HomeSearchCounts | null = null;
export async function homeSearchSummary() {
  const now = Date.now();
  if (lastCounts && now >= lastCounts.asOf && now - lastCounts.asOf < 60_000) return lastCounts;
  try {
    const snapshot = await publicCatalogContext().directory();
    if (!snapshot) return null;
    const result = homeSearchCounts(snapshot, Date.now());
    if (Object.values(result.counts).some(Boolean)) lastCounts = result;
    return result;
  } catch {
    return null;
  }
}
