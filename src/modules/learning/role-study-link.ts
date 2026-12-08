import { applicationStudyId } from "../applications/record-state";
import { skillIdSchema } from "../skills/model";

export const studySkillParam = "studySkill";

export function applicationStudyHref(applicationId: string, skill?: string) {
  const params = new URLSearchParams({ application: applicationId });
  if (skill) params.set(studySkillParam, skill);
  return `/applications/?${params}#${applicationStudyId}`;
}

export function readApplicationStudyFocus(applicationId: string, search: string, hash: string) {
  const params = new URLSearchParams(search);
  const ids = params.getAll("application");
  if (hash !== `#${applicationStudyId}` || ids.length !== 1 || ids[0] !== applicationId)
    return null;
  const skills = params.getAll(studySkillParam);
  return { skill: skills.length === 1 ? skillIdSchema.safeParse(skills[0]).data : undefined };
}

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
