import type { CourseWorkSample } from "@/modules/learning/course-work-samples";
import { msg } from "./i18n";

export const workSampleCopy = {
  "advanced-rag-pipeline": {
    title: msg("Build a RAG evaluation report"),
    prompt: msg(
      "Use public documents to compare keyword retrieval and one alternative on the same ten questions. Include two questions the documents cannot answer.",
    ),
    criteria: msg(
      "Save a short report with the test questions, supporting citations, results for both methods, one failure case and a reproducible setup.",
    ),
    question: msg(
      "When did your retrieval change help or hurt, and how did you check that the answer was supported by its citations?",
    ),
  },
  "agent-evaluation": {
    title: msg("Build an agent evaluation report"),
    prompt: msg(
      "Test a small agent on ten fixed tasks with a stubbed tool. Include a timeout and an invalid tool response. Compare two versions on the same tasks.",
    ),
    criteria: msg(
      "Save a short report with task success, latency, tool failures, one before-and-after trace and a reproducible setup.",
    ),
    question: msg(
      "Which failure did you fix first, and what evidence showed that your change helped without introducing a regression?",
    ),
  },
} satisfies Record<CourseWorkSample, Record<"title" | "prompt" | "criteria" | "question", string>>;
