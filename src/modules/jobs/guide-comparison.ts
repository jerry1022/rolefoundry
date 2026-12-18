import type { Locale } from "@/lib/i18n";
import { comparisonHref, comparisonIds, maxComparedRoles } from "./comparison";

export function guideLocale(value: unknown): Locale | undefined {
  return value === "zh-TW" || value === "ja" || value === "en" ? value : undefined;
}

export function toggleGuidePick(ids: readonly string[], id: string) {
  if (ids.includes(id)) return ids.filter((saved) => saved !== id);
  return ids.length < maxComparedRoles ? [...ids, id] : [...ids];
}

// Construct from public IDs alone. Never copy the guide URL, search terms,
// saved browser list or salary preferences into this link.
export function guideComparisonHref(ids: readonly string[], locale: Locale) {
  if (ids.length < 2 || ids.length > maxComparedRoles) return null;
  const valid = comparisonIds(ids.join(","));
  if (!valid || valid.length !== ids.length || !guideLocale(locale)) return null;
  return comparisonHref(valid) + "&lang=" + locale;
}
export function shareGuideComparison(
  origin: string,
  basePath: string,
  ids: readonly string[],
  locale: Locale,
) {
  const path = guideComparisonHref(ids, locale);
  if (!path) return null;
  return new URL(
    basePath +
      path +
      "&utm_source=rolefoundry_share&utm_medium=referral&utm_campaign=guide_comparison",
    origin,
  ).href;
}
