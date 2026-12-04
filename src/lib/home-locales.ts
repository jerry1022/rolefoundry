import type { Locale } from "./i18n";
export const homeLocalePaths: Record<Locale, string> = { en: "/", "zh-TW": "/zh-tw/", ja: "/ja/" };
/** Only public landing pages navigate on explicit language choice. Private drafts stay mounted. */
export function homeLanguageTarget(path: string, locale: Locale, basePath = "") {
  const local = basePath && path.startsWith(basePath + "/") ? path.slice(basePath.length) : path;
  if (!Object.values(homeLocalePaths).includes(local)) return null;
  return basePath + homeLocalePaths[locale];
}
