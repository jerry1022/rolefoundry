export const courseShortlistLimit = 6;
type SkillRequirement = { priority: string; skills: readonly string[] };
type PracticeOption = { id: string; skills: readonly string[]; practice: { minutes: number } };

/** The shortlist is capped at six, so we can compare all 64 subsets exactly. */
export function fitPracticeSession<T extends PracticeOption>(
  requirements: readonly SkillRequirement[],
  shortlist: readonly T[],
  budgetMinutes: number,
) {
  const tags = new Map<string, number>();
  const untagged: number[] = [];
  for (const [index, requirement] of requirements.entries()) {
    if (requirement.priority !== "mandatory") continue;
    if (!requirement.skills.length) untagged.push(index);
    for (const skill of requirement.skills) if (!tags.has(skill)) tags.set(skill, index);
  }
  const relevant = Array.from(
    new Map(shortlist.slice(0, courseShortlistLimit).map((course) => [course.id, course])).values(),
  ).filter((course) => course.skills.some((skill) => tags.has(skill)));
  const choices = relevant.filter((course) => course.practice.minutes <= budgetMinutes);
  const required = [...tags.keys()];
  const taggedBy = (courses: T[]) =>
    required.filter((skill) => courses.some((course) => course.skills.includes(skill)));
  let best = { courses: [] as T[], minutes: 0, skills: [] as string[] };
  for (let mask = 1; mask < 2 ** choices.length; mask++) {
    const courses = choices.filter((_, i) => mask & (1 << i));
    const minutes = courses.reduce((sum, course) => sum + course.practice.minutes, 0);
    if (minutes > budgetMinutes) continue;
    const skills = taggedBy(courses);
    if (
      skills.length > best.skills.length ||
      (skills.length === best.skills.length &&
        (minutes < best.minutes ||
          (minutes === best.minutes && courses.length < best.courses.length)))
    )
      best = { courses, minutes, skills };
  }
  const available = taggedBy(relevant);
  const focus = (skill: string) => ({ skill, index: tags.get(skill)! });
  // Give each exercise its own matching requirement, counting shared skills once.
  const assigned = new Set<string>();
  const steps = best.courses.map((course) => {
    const topics = best.skills.filter(
      (skill) => course.skills.includes(skill) && !assigned.has(skill),
    );
    for (const skill of topics) assigned.add(skill);
    return { course, targets: topics.map(focus) };
  });
  return {
    minutes: best.minutes,
    steps,
    required: required.length,
    matched: best.skills.length,
    untagged,
    later: available.filter((skill) => !assigned.has(skill)).map(focus),
    outside: required.filter((skill) => !available.includes(skill)).map(focus),
    shortest: relevant.length ? Math.min(...relevant.map((c) => c.practice.minutes)) : null,
  };
}
