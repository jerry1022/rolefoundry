import type { Locale } from "../../lib/i18n";

export const sampleRoot = "/interviews/sample/";

export function sampleHref(locale: Locale) {
  return locale === "en" ? sampleRoot : sampleRoot + locale.toLowerCase() + "/";
}
