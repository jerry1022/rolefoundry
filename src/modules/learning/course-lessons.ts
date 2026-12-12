export const pytorchCourse = {
  title: "PyTorch for Deep Learning",
  path: "/specializations/pytorch-for-deep-learning-professional-certificate",
} as const;

export const dataAnalyticsCourse = {
  title: "Data Analytics",
  path: "/specializations/data-analytics",
} as const;

export const pydanticWorkflowsCourse = {
  title: "Pydantic for LLM Workflows",
  path: "/courses/pydantic-for-llm-workflows",
} as const;

export const courseLessons = {
  "advanced-rag-pipeline": {
    path: "/courses/building-evaluating-advanced-rag",
    discussion: "building-and-evaluating-advanced-rag-applications/402",
    skill: "rag",
    title: "Advanced RAG Pipeline",
    minutes: 15,
  },
  "model-graded-evals": {
    path: "/courses/automated-testing-llmops",
    discussion: "automated-testing-for-llmops/422",
    skill: "evaluation",
    title: "Automating Model-Graded Evals",
    minutes: 7,
  },
  "rag-embeddings": {
    path: "/courses/embedding-models-from-architecture-to-implementation",
    discussion: "embedding-models-from-architecture-to-implementat/462",
    skill: "rag",
    title: "Using embeddings in RAG",
    minutes: 5,
  },
  "first-voice-agent": {
    path: "/courses/building-live-voice-agents-with-googles-adk",
    discussion: "building-live-voice-agents-with-google-s-adk/575",
    skill: "agents",
    title: "Build your first agent",
    minutes: 9,
  },
  reranking: {
    path: "/courses/advanced-retrieval-for-ai",
    discussion: "advanced-retrieval-for-ai-with-chroma/414",
    skill: "rag",
    title: "Cross-encoder re-ranking",
    minutes: 6,
  },
  "agent-evaluation": {
    path: "/courses/evaluating-ai-agents",
    discussion: "evaluating-ai-agents/504",
    skill: "evaluation",
    title: "Adding structure to your evaluations",
    minutes: 7,
  },
  "validate-llm-output": {
    path: pydanticWorkflowsCourse.path,
    discussion: "pydantic-for-llm-workflows/552",
    skill: "agents",
    title: "Validating LLM responses",
    minutes: 15,
  },
  "python-file-handling": {
    path: "/courses/ai-python-for-beginners",
    discussion: "ai-python-for-beginners-sc/533",
    skill: "python",
    title: "Using files in Python",
    minutes: 5,
  },
  "sql-database-connection": {
    path: "/courses/building-your-own-database-agent",
    discussion: "building-your-own-database-agent/454",
    skill: "sql",
    title: "Connecting to a SQL Database",
    minutes: 10,
  },
  "agent-human-review": {
    path: "/courses/event-driven-agentic-document-workflows",
    discussion: "event-driven-agentic-document-workflows/513",
    skill: "agents",
    title: "Human in the Loop",
    minutes: 8,
  },
} as const;

export type CourseLessonId = keyof typeof courseLessons;

function courseLessonForUrl(url: string, skill?: string): CourseLessonId | undefined {
  let page: URL;
  try {
    page = new URL(url);
  } catch {
    return undefined;
  }
  if (page.origin !== "https://www.deeplearning.ai" || page.username || page.password) return;
  const path = page.pathname.replace(/\/$/, "");
  return (Object.keys(courseLessons) as CourseLessonId[]).find(
    (id) =>
      courseLessons[id].path === path && (skill === undefined || courseLessons[id].skill === skill),
  );
}

export function matchingCourseLesson(url: string, skill: string) {
  return courseLessonForUrl(url, skill);
}

export function courseDiscussionHref(url: string) {
  const lesson = courseLessonForUrl(url);
  return lesson
    ? `https://community.deeplearning.ai/c/short-course-q-a/${courseLessons[lesson].discussion}`
    : null;
}
