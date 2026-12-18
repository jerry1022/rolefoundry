import type { BeforeSendEvent } from "@vercel/analytics/next";

// These are the links we publish. Never forward arbitrary marketing parameter values.
const campaigns = [
  { utm_source: "github", utm_medium: "referral", utm_campaign: "project_about" },
  { utm_source: "github", utm_medium: "referral", utm_campaign: "company_skills" },
  { utm_source: "github", utm_medium: "referral", utm_campaign: "course_jobs" },
  { utm_source: "rolefoundry_feed", utm_medium: "rss" },
  { utm_source: "rolefoundry_share", utm_medium: "referral", utm_campaign: "company_skills" },
  { utm_source: "rolefoundry_share", utm_medium: "referral", utm_campaign: "role_practice" },
  { utm_source: "rolefoundry_share", utm_medium: "referral", utm_campaign: "role_courses" },
  { utm_source: "rolefoundry_share", utm_medium: "referral", utm_campaign: "skill_courses" },
  { utm_source: "rolefoundry_share", utm_medium: "referral", utm_campaign: "course_jobs" },
  { utm_source: "rolefoundry_share", utm_medium: "referral", utm_campaign: "course_study_invite" },
  { utm_source: "rolefoundry_share", utm_medium: "referral", utm_campaign: "city_jobs" },
  { utm_source: "rolefoundry_share", utm_medium: "referral", utm_campaign: "guide_comparison" },
] as const;

export function safeAnalyticsEvent(event: BeforeSendEvent, origin: string): BeforeSendEvent | null {
  let url: URL;
  try {
    url = new URL(event.url, origin);
  } catch {
    return null;
  }
  if (url.origin !== origin || url.username || url.password || !/^https?:$/.test(url.protocol))
    return null;
  const path = url.pathname;
  if (
    /^\/(?:account|admin|api|share|proof)(?:\/|$)/i.test(path) ||
    !/^\/(?:[a-z0-9-]{1,80}\/){0,4}[a-z0-9-]{0,80}$/.test(path)
  )
    return null;

  const params = url.searchParams;
  const campaign = campaigns.find((fields) =>
    Object.entries(fields).every(([field, value]) => {
      const values = params.getAll(field);
      return values.length === 1 && values[0] === value;
    }),
  );
  url.search = campaign ? new URLSearchParams(campaign).toString() : "";
  url.hash = "";
  return { ...event, url: url.href };
}
