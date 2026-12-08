import {
  parseWarmupDraft,
  serializeWarmupDraft,
  type PortableWarmup,
} from "@/modules/outcomes/portable-warmup";

const key = "rolefoundry.rag-benchmark-portfolio";

export function stageRagPortfolioDraft(draft: PortableWarmup) {
  try {
    sessionStorage.setItem(key, serializeWarmupDraft(draft));
  } catch {
    // The portfolio form and JSON download still work when browser storage is blocked.
  }
}

export function takeRagPortfolioDraft(): PortableWarmup | null {
  try {
    const value = sessionStorage.getItem(key);
    if (value === null) return null;
    sessionStorage.removeItem(key);
    return parseWarmupDraft(new TextEncoder().encode(value));
  } catch {
    return null;
  }
}
