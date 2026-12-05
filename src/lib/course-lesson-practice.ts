import { msg } from "./i18n";
import type { CourseLessonId } from "@/modules/learning/course-lessons";

export const lessonPracticeCriteria = msg(
  "Keep the example and the observed result for each case in a short README.",
);

export const lessonPractice = {
  reranking: msg(
    "Compare the top five results with and without reranking on ten queries. Record relevance, latency, and one failure.",
  ),
  "agent-evaluation": msg(
    "Evaluate two versions of one agent step on five fixed cases. Record the pass rate and explain a failure that would block release.",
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
