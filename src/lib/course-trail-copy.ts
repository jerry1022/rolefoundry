import { msg } from "./i18n";

/**
 * Registers trail prose for translation. The same English strings live on each trail record;
 * tests/unit/course-trails.test.ts keeps the two copies identical.
 */
export const courseTrailCopy = {
  "rag-citations": {
    hook: msg("The citation is right. Why is the answer wrong?"),
    detail: msg(
      "A RAG assistant quotes the right page and still names the wrong refund window. Study the official lesson, then decide which step failed.",
    ),
    proof: msg("After the lesson, trace one unsupported claim from retrieval to the final answer."),
  },
  "prompt-testing": {
    hook: msg("Five examples pass. Is the prompt ready?"),
    detail: msg(
      "A revised prompt works on the demo set. Study how to iterate, then pick a test that can show a regression.",
    ),
    proof: msg(
      "After the lesson, explain why repeating the same five examples is not enough evidence.",
    ),
  },
  "llm-latency": {
    hook: msg("Throughput doubled. Would you ship?"),
    detail: msg(
      "Tokens per second went up, and people wait longer for the first token. Study the benchmarking lesson, then defend the release with two metrics.",
    ),
    proof: msg(
      "After the lesson, name which number improved and which limit the release still missed.",
    ),
  },
  "agent-evals": {
    hook: msg("The agent finished. Did it do the right work?"),
    detail: msg(
      "A tool trace can look complete and still miss the task. Study how to structure an evaluation, then find the first wrong step.",
    ),
    proof: msg(
      "After the lesson, point to the first failed step instead of judging only the final message.",
    ),
  },
  "sql-rows": {
    hook: msg("The query returned rows. Are they the right rows?"),
    detail: msg(
      "A join can double-count customers and still look tidy. Study the database-agent lesson, then catch the duplicate rows.",
    ),
    proof: msg(
      "After the lesson, explain which key failed to match and what the count should have been.",
    ),
  },
  "llm-regression": {
    hook: msg("Three bugs are fixed. What got worse?"),
    detail: msg(
      "A change looks better on the cases you watched. Study model-graded evals, then check for a regression you did not expect.",
    ),
    proof: msg(
      "After the lesson, name one case that got worse and how you would catch the next one.",
    ),
  },
} as const;
