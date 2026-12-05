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
  "python-file-handling": {
    path: "/courses/ai-python-for-beginners",
    skill: "python",
    title: "Using files in Python",
    minutes: 5,
  },
  "sql-database-connection": {
    path: "/courses/building-your-own-database-agent",
    skill: "sql",
    title: "Connecting to a SQL Database",
    minutes: 10,
  },
  "agent-human-review": {
    path: "/courses/event-driven-agentic-document-workflows",
    skill: "agents",
    title: "Human in the Loop",
    minutes: 8,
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
