export const roleStudyPlanId = "role-weekly-study";
export const studyExerciseParam = "studyExercise";

export function studyExerciseKey(
  roleVersionId: string,
  requirement: number | string,
  courseVersionId?: string,
  lessonId?: string,
) {
  return [roleVersionId, requirement, courseVersionId ?? "practice", lessonId ?? "general"].join(
    ":",
  );
}

export function roleStudyPlanHref(jobId: string) {
  return `/roles/${encodeURIComponent(jobId)}/#${roleStudyPlanId}`;
}

/** Private navigation only. Keep this hint out of shared and downloaded study plans. */
export function trackedStudyPracticeHref(
  href: string,
  applicationId: string,
  exerciseKey?: string | null,
) {
  const [path, query] = href.split("?", 2);
  const params = new URLSearchParams(query);
  params.set("fromApplication", applicationId);
  if (exerciseKey) params.set(studyExerciseParam, exerciseKey);
  return `${path}?${params}`;
}
