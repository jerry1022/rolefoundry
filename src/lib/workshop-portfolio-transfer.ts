import {
  parseWarmupDraft,
  serializeWarmupDraft,
  type PortableWarmup,
} from "@/modules/outcomes/portable-warmup";

import type { WorkshopPortfolioKind } from "@/modules/outcomes/work-sample-portfolio";

export function stageWorkshopPortfolioDraft(kind: WorkshopPortfolioKind, draft: PortableWarmup) {
  try {
    sessionStorage.setItem(`rolefoundry.${kind}-portfolio`, serializeWarmupDraft(draft));
    return true;
  } catch {
    // The portfolio form and JSON download still work when browser storage is blocked.
    return false;
  }
}

export function takeWorkshopPortfolioDraft(kind: WorkshopPortfolioKind): PortableWarmup | null {
  try {
    const key = `rolefoundry.${kind}-portfolio`;
    const value = sessionStorage.getItem(key);
    if (value === null) return null;
    sessionStorage.removeItem(key);
    return parseWarmupDraft(new TextEncoder().encode(value));
  } catch {
    return null;
  }
}
