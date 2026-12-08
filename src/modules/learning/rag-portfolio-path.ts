import { courseLessons, matchingCourseLesson, type CourseLessonId } from "./course-lessons";
import type { CourseCatalog } from "./ports";
import { z } from "zod";
import type { PublishedJob } from "../jobs/model";
import {
  isReviewedDeepLearningCourse,
  requirementCourseMatches,
  requirementCourseTeachingSkill,
} from "./role-resources";

export const ragPortfolioPathId = "rag-portfolio-path";
export const ragPortfolioPathHref = "/courses/rag-project/";

export function isRagProjectRequirement(requirement: PublishedJob["requirements"][number]) {
  return (
    requirement.skills.includes("rag") ||
    requirementCourseMatches([requirement]).some(
      ({ topic }) => requirementCourseTeachingSkill(topic.key) === "rag",
    )
  );
}

export function ragPortfolioRoleHref(job: Pick<PublishedJob, "id" | "versionId" | "requirements">) {
  const mandatory = job.requirements.findIndex(
    (requirement) => requirement.priority === "mandatory" && isRagProjectRequirement(requirement),
  );
  const requirement =
    mandatory < 0 ? job.requirements.findIndex(isRagProjectRequirement) : mandatory;
  if (requirement < 0) return undefined;
  const params = new URLSearchParams({
    job: job.id,
    version: job.versionId,
    requirement: String(requirement),
  });
  return `${ragPortfolioPathHref}?${params}`;
}

export function ragPortfolioRoleId(params: URLSearchParams) {
  const ids = params.getAll("job");
  const versions = params.getAll("version");
  const indexes = params.getAll("requirement");
  if (
    ids.length !== 1 ||
    versions.length !== 1 ||
    indexes.length !== 1 ||
    !z.uuid().safeParse(versions[0]).success ||
    !/^(?:0|[1-9][0-9]{0,2})$/.test(indexes[0])
  )
    return;
  return z.uuid().safeParse(ids[0]).data;
}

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
