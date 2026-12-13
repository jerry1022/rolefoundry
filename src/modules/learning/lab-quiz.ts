import type { Locale } from "../../lib/i18n";
import { careerPathIds, type CareerPathId } from "../jobs/specializations";

export function labLibraryHref(locale: Locale, id?: CareerPathId) {
  const path = "/courses/portfolio-labs/" + (locale === "en" ? "" : locale.toLowerCase() + "/");
  return id ? path + "#lab=" + id : path;
}
export function sharedLab(hash: string) {
  return careerPathIds.find((id) => hash === "#lab=" + id);
}
