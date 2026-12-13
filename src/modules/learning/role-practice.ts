import type { Locale } from "../../lib/i18n";
import type { CareerPathId } from "../jobs/specializations";
import { roleCourseHref } from "./role-finder";

export const practicePaths = [
  "data-engineering",
  "ai-automation-operations",
  "ai-design-content",
] as const satisfies readonly CareerPathId[];
export type PracticePath = (typeof practicePaths)[number];
// Dated reading references for original exercises. No catalog records or availability assertions.
export const practiceSources = [
  {
    id: "late-events",
    path: "data-engineering",
    company: "TikTok",
    title: "Big Data Engineer Intern (TikTok Recommendation Architecture) - 2027 Start",
    location: "Singapore",
    url: "https://lifeattiktok.com/search/7667911073505085749",
  },
  {
    id: "reconcile",
    path: "data-engineering",
    company: "AIFT",
    title: "Senior Data Engineer, Virtual Insurance",
    location: "Taiwan",
    url: "https://job-boards.greenhouse.io/aift/jobs/5810418004",
  },
  {
    id: "throughput",
    path: "data-engineering",
    company: "Binance",
    title: "Senior Data Engineer - Square (APAC Remote)",
    location: "Taiwan · Singapore · Hong Kong",
    url: "https://job-boards.greenhouse.io/binance/jobs/5028320101",
  },
  {
    id: "review-queue",
    path: "ai-automation-operations",
    company: "TikTok",
    title: "AI Model and Agent Operation Project Intern (Business Integrity) - 2027 Start",
    location: "Singapore",
    url: "https://lifeattiktok.com/search/7685635965980821813",
  },
  {
    id: "support",
    path: "ai-automation-operations",
    company: "Tomofun",
    title: "Sr. IT Engineer",
    location: "Taipei",
    url: "https://job-boards.greenhouse.io/tomofunfurbo/jobs/7492790003",
  },
  {
    id: "conflict",
    path: "ai-automation-operations",
    company: "ispace",
    title: "AI & Innovation Specialist",
    location: "Tokyo",
    url: "https://jobs.lever.co/ispace-inc/202ef121-3a08-496c-8044-2c6131f1e5a9",
  },
  {
    id: "undo",
    path: "ai-design-content",
    company: "TikTok",
    title: "AI Product Design Intern (TikTok-Design)-2027 Start",
    location: "Singapore",
    url: "https://lifeattiktok.com/search/7667861682171611397",
  },
  {
    id: "formats",
    path: "ai-design-content",
    company: "Lalamove",
    title: "Graphic Designer",
    location: "Tokyo",
    url: "https://jobs.lever.co/lalamove/ee5656f6-d641-406b-8cc9-3f1fe3cc8f19",
  },
  {
    id: "voice",
    path: "ai-design-content",
    company: "Crypto.com",
    title: "Senior Graphic Designer, Special Projects",
    location: "Tokyo",
    url: "https://jobs.lever.co/crypto/a5cdeb79-fa47-455c-b3c7-949f811b7f56",
  },
] as const;
export type PracticeCase = (typeof practiceSources)[number];

export function practiceFromHash(hash: string) {
  return practiceSources.find(({ id }) => hash === "#case=" + id) ?? practiceSources[0];
}

export function rolePracticeHref(locale: Locale, item?: PracticeCase) {
  const base = "/courses/role-practice/" + (locale === "en" ? "" : locale.toLowerCase() + "/");
  return item ? base + "#case=" + item.id : base;
}

export function practiceCourseHref(path: PracticePath) {
  const url = new URL(roleCourseHref(path));
  url.searchParams.set("utm_campaign", "role_practice");
  return url.href;
}
