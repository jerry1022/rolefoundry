import { msg } from "@/lib/i18n";
import type { InterviewChallenge } from "@/modules/learning/interview-challenges";
export const prompts = {
  "rag-citations": {
    followUp: msg("What if the right passage was retrieved but cropped before generation?"),
    title: msg("Right source, wrong answer"),
    scenario: msg(
      "Your RAG assistant says returns are allowed for 30 days. The cited policy says 14. What would you inspect first?",
    ),
    goal: msg("Trace one unsupported claim from retrieval to the final answer."),
    answer: 1,
    choices: [
      {
        label: msg("Retrieve more passages."),
        feedback: msg(
          "More text may add conflicting dates. First check whether the correct sentence reached the model.",
        ),
      },
      {
        label: msg("Compare the exact model input with the cited sentence."),
        feedback: msg(
          "If the 14-day clause is missing, trace retrieval and truncation. If it is present, check how the model used it.",
        ),
      },
      {
        label: msg("Lower the generation temperature."),
        feedback: msg(
          "A repeatable answer can still be wrong. Inspect the evidence before changing generation settings.",
        ),
      },
    ],
  },
  "prompt-testing": {
    followUp: msg("How would you catch a regression on a rare ticket type?"),
    title: msg("Will the new prompt hold up?"),
    scenario: msg(
      "A revised support prompt gets all five examples right after several edits. Which test would give you the strongest evidence of improvement?",
    ),
    goal: msg("Refine a prompt, then explain what changed on a case you held back."),
    answer: 2,
    choices: [
      {
        label: msg("Repeat the same five examples ten times."),
        feedback: msg(
          "Repeats tell you about consistency on familiar cases. New cases can expose rules that only fit those five.",
        ),
      },
      {
        label: msg("Test the revision on easier tickets than the original."),
        feedback: msg(
          "Different difficulty makes the result ambiguous. Give both prompts the same unseen tickets.",
        ),
      },
      {
        label: msg("Score both prompts on the same unseen tickets using a fixed rubric."),
        feedback: msg(
          "Keep model settings fixed and review regressions by ticket type. Save one case where the revision did worse.",
        ),
      },
    ],
  },
  "llm-latency": {
    followUp: msg("Which batching setting would you change first, and what would stay fixed?"),
    title: msg("Twice the throughput, longer waits"),
    scenario: msg(
      "Under the same load, a vLLM change doubles tokens per second. The p95 time to first token rises from 0.8 to 1.9 seconds. The release limit is 1.2 seconds. What do you do?",
    ),
    goal: msg("Benchmark a serving change and defend a release decision with two metrics."),
    answer: 0,
    choices: [
      {
        label: msg("Hold the release and retest batching under the same load."),
        feedback: msg(
          "The p95 exceeds the limit. Change one setting at a time and report both throughput and p95 latency.",
        ),
      },
      {
        label: msg("Ship because aggregate throughput doubled."),
        feedback: msg(
          "Total throughput hides slow starts. The release criterion specifically limits time to first token.",
        ),
      },
      {
        label: msg("Replace p95 with the mean and reconsider."),
        feedback: msg(
          "A mean can hide long waits. Keep the agreed percentile when comparing releases.",
        ),
      },
    ],
  },
} satisfies Record<
  InterviewChallenge["slug"],
  {
    title: string;
    scenario: string;
    goal: string;
    followUp: string;
    answer: 0 | 1 | 2;
    choices: [Choice, Choice, Choice];
  }
>;
type Choice = { label: string; feedback: string };
