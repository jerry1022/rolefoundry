import { courseLessons, matchingCourseLesson, type CourseLessonId } from "./course-lessons";
import type { CourseCatalog } from "./ports";
import { isReviewedDeepLearningCourse } from "./role-resources";

export const ragPortfolioPathId = "rag-portfolio-path";
export const ragPortfolioPathHref = `/courses/#${ragPortfolioPathId}`;

export const ragPortfolioStages = [
  { lessonId: "advanced-rag-pipeline", search: "Building and Evaluating Advanced RAG" },
  { lessonId: "reranking", search: "Advanced Retrieval for AI with Chroma" },
  { lessonId: "model-graded-evals", search: "Automated Testing for LLMOps" },
] as const satisfies readonly { lessonId: CourseLessonId; search: string }[];

export async function loadRagPortfolioStages(
  catalog: Pick<CourseCatalog, "list">,
  signal: AbortSignal,
) {
  return Promise.all(
    ragPortfolioStages.map(async ({ lessonId, search }) => {
      const { skill } = courseLessons[lessonId];
      try {
        const result = await catalog.list({ q: search }, signal);
        const course = result.data.find(
          (entry) =>
            isReviewedDeepLearningCourse(entry) &&
            matchingCourseLesson(entry.url, skill) === lessonId,
        );
        return { lessonId, course, failed: false };
      } catch {
        return { lessonId, course: undefined, failed: true };
      }
    }),
  );
}
