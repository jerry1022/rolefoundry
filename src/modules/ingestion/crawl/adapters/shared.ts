import { ImportFailure } from "../../model";
import type { CrawledPosting, CrawledSalary } from "../model";
import { crawlLimits } from "../model";

export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    throw new ImportFailure("malformed-json");
  }
}

export function workplace(value: string | null | undefined): CrawledPosting["workplace"] {
  const key = (value ?? "").toLowerCase().replace(/[^a-z]/g, "");
  if (key.startsWith("remote")) return "Remote";
  if (key.startsWith("hybrid")) return "Hybrid";
  if (key === "onsite" || key === "inoffice" || key === "office") return "On-site";
  return null;
}

export function salary(
  min: number | null | undefined,
  max: number | null | undefined,
  currency: string | null | undefined,
  interval: CrawledSalary["interval"] | null,
): CrawledSalary | null {
  const low = typeof min === "number" && min > 0 ? min : null,
    high = typeof max === "number" && max > 0 ? max : null,
    code = (currency ?? "").trim().toUpperCase();
  if ((low === null && high === null) || !/^[A-Z]{3}$/.test(code) || !interval) return null;
  if (low !== null && high !== null && low > high) return null;
  return { min: low, max: high, currency: code, interval };
}

export function text(value: unknown, max = 200): string | null {
  if (typeof value !== "string") return null;
  const clean = value.replace(/\s+/g, " ").trim();
  return clean ? clean.slice(0, max) : null;
}

/** Keep the primary display label and add whole employer-provided locations within the catalog limit. */
export function joinPostedLocations(primary: unknown, additional: readonly unknown[] = []) {
  const limit = 200;
  const key = (label: string) => label.normalize("NFKC").toLowerCase();
  let location = text(primary, limit) ?? "";
  const seen = new Set(location ? [key(location)] : []);

  for (const value of additional) {
    const label = text(value, limit + 1);
    if (!label || /[\x00-\x1f\x7f]/.test(label)) continue;
    const normalized = key(label);
    if (seen.has(normalized)) continue;
    const combined = location ? `${location}; ${label}` : label;
    if (combined.length > limit) continue;
    seen.add(normalized);
    location = combined;
  }
  return location || null;
}

/** A listing past the parse bound is cut and must not be used to detect closures. */
export function bounded<T>(items: readonly T[]): { items: T[]; complete: boolean } {
  return {
    items: items.slice(0, crawlLimits.postings),
    complete: items.length <= crawlLimits.postings,
  };
}
