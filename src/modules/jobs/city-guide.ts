import type { Locale } from "@/lib/i18n";
import { companyKey, type CompanyOpening } from "./company-directory";
import { catalogLocationMatches } from "./location";
import type { JobQuery } from "./model";

export const jobCities = ["taipei", "tokyo"] as const;
export type JobCity = (typeof jobCities)[number];
export const cityLanguages = ["en", "zh-TW", "ja"] as const;
export const cityNames = {
  taipei: { en: "Taipei", "zh-TW": "臺北", ja: "台北" },
  tokyo: { en: "Tokyo", "zh-TW": "東京", ja: "東京" },
} as const;

export function cityGuideHref(city: JobCity, locale: Locale) {
  return `/jobs/cities/${city}/` + (locale === "en" ? "" : locale.toLowerCase() + "/");
}

export function cityQuery(city: JobCity, skill?: string): JobQuery {
  return {
    q: "",
    location: cityNames[city].en,
    freshness: "employer-confirmed",
    requiredSkill: skill,
    sort: "newest",
    limit: 20,
  };
}

export function cityOpenings(city: JobCity, openings: readonly CompanyOpening[]) {
  return openings.filter(
    (job) =>
      job.employerConfirmed && catalogLocationMatches(job.location ?? "", cityNames[city].en),
  );
}

export function employerCount(openings: readonly Pick<CompanyOpening, "company">[]) {
  return new Set(openings.map((job) => companyKey(job.company))).size;
}

export function shareCity(origin: string, city: JobCity, locale: Locale) {
  const link = new URL(cityGuideHref(city, locale), origin);
  link.search = "utm_source=rolefoundry_share&utm_medium=referral&utm_campaign=city_jobs";
  return link.href;
}
