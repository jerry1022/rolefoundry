export const roleStudyPlanId = "role-weekly-study";

export function roleStudyPlanHref(jobId: string) {
  return `/roles/${encodeURIComponent(jobId)}/#${roleStudyPlanId}`;
}
