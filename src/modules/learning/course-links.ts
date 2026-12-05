import { courseQuerySchema, type CourseQuery, type LearningCourse } from "./model";
export const courseFilterKeys = ["q", "skill", "difficulty", "time"] as const;
export function courseFiltersFromSearch(search: string): CourseQuery | null {
  const params = new URLSearchParams(search);
  if (courseFilterKeys.some((key) => params.getAll(key).length > 1)) return null;
  const result = courseQuerySchema.safeParse(
    Object.fromEntries(
      courseFilterKeys.filter((key) => params.has(key)).map((key) => [key, params.get(key)]),
    ),
  );
  return result.success ? result.data : null;
}

export function coursePracticeHref(
  href: string,
  course: LearningCourse,
  match: string | { topic: string },
) {
  const [path, query] = href.split("?", 2);
  const params = new URLSearchParams(query);
  params.set("course", course.id);
  params.set("courseVersion", course.versionId);
  if (typeof match === "string") params.set("skill", match);
  else params.set("topic", match.topic);
  return `${path}?${params}`;
}

export function publicCoursePracticeHref(course: Pick<LearningCourse, "id" | "versionId">) {
  const params = new URLSearchParams({ course: course.id, courseVersion: course.versionId });
  return `/warmup/?${params}`;
}
