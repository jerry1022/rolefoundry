export const courseLessons = {
  reranking: {
    path: "/courses/advanced-retrieval-for-ai",
    skill: "rag",
    title: "Cross-encoder re-ranking",
    minutes: 6,
  },
  "agent-evaluation": {
    path: "/courses/evaluating-ai-agents",
    skill: "evaluation",
    title: "Adding structure to your evaluations",
    minutes: 7,
  },
} as const;

export type CourseLessonId = keyof typeof courseLessons;

export function matchingCourseLesson(url: string, skill: string): CourseLessonId | undefined {
  const page = new URL(url);
  if (page.origin !== "https://www.deeplearning.ai" || page.username || page.password) return;
  const path = page.pathname.replace(/\/$/, "");
  return (Object.keys(courseLessons) as CourseLessonId[]).find(
    (id) => courseLessons[id].path === path && courseLessons[id].skill === skill,
  );
}
