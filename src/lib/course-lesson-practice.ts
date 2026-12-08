import { msg } from "./i18n";
import type { CourseLessonId } from "@/modules/learning/course-lessons";

export const lessonPracticeCriteria = msg(
  "Keep the example and the observed result for each case in a short README.",
);

export const lessonPractice = {
  "advanced-rag-pipeline": msg(
    "Run six questions against two retrieval settings on the same toy document collection. Record whether the cited passage supports each answer.",
  ),
  "model-graded-evals": msg(
    "Grade five synthetic answers against a fixed rubric. Compare the grades with your manual labels and save one disagreement as a regression test.",
  ),
  "rag-embeddings": msg(
    "Run the same five search queries with keyword search and embedding search. Save the top three results for each and explain one mismatch.",
  ),
  "first-voice-agent": msg(
    "Run a voice agent on three synthetic requests. Include one interruption and record whether it stops speaking and follows the new request.",
  ),
  reranking: msg(
    "Compare the top five results with and without reranking on ten queries. Record relevance, latency, and one failure.",
  ),
  "agent-evaluation": msg(
    "Evaluate two versions of one agent step on five fixed cases. Record the pass rate and explain a failure that would block release.",
  ),
  "validate-llm-output": msg(
    "Compare a JSON parser with a strict schema on the same fictional support tickets. Record which replies cannot be routed safely.",
  ),
  "python-file-handling": msg(
    "Write a Python script that summarizes a text file. Test a normal, empty, and missing file, then document the results.",
  ),
  "sql-database-connection": msg(
    "Connect to a local sample database, compare an inner join with a left join, and explain why the row counts differ.",
  ),
  "agent-human-review": msg(
    "Add a human approval step to a sample document workflow. Show what happens when someone approves, rejects, or does not respond.",
  ),
} satisfies Record<CourseLessonId, string>;

export const lessonRetakeCriteria = {
  "advanced-rag-pipeline": msg(
    "Use the same questions to compare how often the retrieved passages support each answer.",
  ),
  "model-graded-evals": msg(
    "Compare model grades with the same human labels and identify a disagreement to retest.",
  ),
  "rag-embeddings": msg(
    "Compare keyword and embedding results for the same queries and explain one mismatch.",
  ),
  "first-voice-agent": msg(
    "Show where the agent stopped speaking during the interruption and how it handled the new request.",
  ),
  reranking: msg("Compare relevance and latency on the same queries."),
  "agent-evaluation": msg(
    "Compare pass rates on the same cases and explain which failure blocks release.",
  ),
  "validate-llm-output": msg(
    "Explain one reply that parsed as JSON but failed validation, and what the workflow should do next.",
  ),
  "python-file-handling": msg("Compare what the script did with a normal, empty and missing file."),
  "sql-database-connection": msg(
    "Use the same tables to explain which rows each join returned and why the counts differed.",
  ),
  "agent-human-review": msg(
    "Trace what the workflow did after approval, rejection and no response.",
  ),
} satisfies Record<CourseLessonId, string>;
