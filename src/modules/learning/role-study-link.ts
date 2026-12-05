export const roleStudyPlanId = "role-weekly-study";

export function roleStudyPlanHref(jobId: string) {
  return `/roles/${encodeURIComponent(jobId)}/#${roleStudyPlanId}`;
}

/** Private navigation only. Keep this hint out of shared and downloaded study plans. */
export function trackedStudyPracticeHref(href: string, applicationId: string) {
  const [path, query] = href.split("?", 2);
  const params = new URLSearchParams(query);
  params.set("fromApplication", applicationId);
  return `${path}?${params}`;
}
