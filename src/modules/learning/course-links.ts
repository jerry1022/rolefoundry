import { courseQuerySchema, type CourseQuery, type LearningCourse } from "./model";
export function courseFiltersFromSearch(search: string): CourseQuery | null {
  const params = new URLSearchParams(search);
  if (["q", "skill", "difficulty"].some((key) => params.getAll(key).length > 1)) return null;
  const result = courseQuerySchema.safeParse(
    Object.fromEntries(
      ["q", "skill", "difficulty"]
        .filter((key) => params.has(key))
        .map((key) => [key, params.get(key)]),
    ),
  );
  return result.success ? result.data : null;
}

export function coursePracticeHref(href: string, course: LearningCourse, skill: string) {
  const [path, query] = href.split("?", 2);
  const params = new URLSearchParams(query);
  params.set("course", course.id);
  params.set("courseVersion", course.versionId);
  params.set("skill", skill);
  return `${path}?${params}`;
}
