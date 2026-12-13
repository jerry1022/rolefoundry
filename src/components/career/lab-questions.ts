import { msg } from "@/lib/i18n";
import type { CareerPathId } from "@/lib/career-paths";
type Quiz = {
  question: string;
  choices: [string, string, string];
  answer: 0 | 1 | 2;
  reason: string;
};
export const quiz: Record<CareerPathId, Quiz> = {
  "ai-llm-applications": {
    question: msg(
      "Count only answers that match the policy and cite a matching passage. How many pass?",
    ),
    choices: ["1", "2", "3"],
    answer: 1,
    reason: msg(
      "Only Q2 and Q6 match in all three columns. Q3 gives the right number without a passage. Check retrieval and answer quality separately.",
    ),
  },
  "machine-learning": {
    question: msg(
      "A score of 0.50 or higher triggers an alert. Which customer left without an alert?",
    ),
    choices: ["C5", "C2", "C3"],
    answer: 0,
    reason: msg(
      "C5 left with a score of 0.44. Lowering the threshold to 0.40 catches C5 but still gives a false alarm for C2.",
    ),
  },
  "data-analytics-science": {
    question: msg("Count each visitor once. Which version converts a larger share of visitors?"),
    choices: ["A", "B", msg("Equal")],
    answer: 2,
    reason: msg(
      "Both convert one of three visitors. B looks better per event because V4 converts twice. Decide what you are counting before comparing rates.",
    ),
  },
  "data-engineering": {
    question: msg(
      "Keep the newest revision of each order per source. How many units remain after loading this batch twice?",
    ),
    choices: ["15", "8", "30"],
    answer: 1,
    reason: msg(
      "O1 contributes 3, the newer O2 contributes 4 and O3 contributes 1. Replaying the batch must keep the total at 8.",
    ),
  },
  "mlops-platform": {
    question: msg(
      "For the candidate, what is the 19th fastest of 20 requests in milliseconds (nearest-rank p95)?",
    ),
    choices: ["60", "90", "360"],
    answer: 2,
    reason: msg(
      "18 requests take 60 ms and two take 360 ms. The 19th takes 360 ms, over the 250 ms budget despite a 90 ms average.",
    ),
  },
  "computer-vision-edge": {
    question: msg(
      "A score of at least 0.50 flags a defect. Which frame contains a defect the model misses?",
    ),
    choices: ["F6", "F4", "F7"],
    answer: 0,
    reason: msg(
      "F6 has a defect but scores 0.42 in dim light. At 0.40 it is caught, but F4 and F7 become false alarms.",
    ),
  },
  "ai-product-consulting": {
    question: msg(
      "For routine tickets only, how many minutes does assistance save after human review?",
    ),
    choices: ["19", "11", "31"],
    answer: 1,
    reason: msg(
      "T1 saves 5 minutes, T2 saves 4 and T4 saves 2. The total is 11. Check urgent cases separately because both require rework.",
    ),
  },
  "ai-automation-operations": {
    question: msg(
      "Which event has the highest confidence yet needs review because its amount is missing?",
    ),
    choices: ["E4", "E5", "E2"],
    answer: 2,
    reason: msg(
      "E2 scores 0.99 but amount_present is 0. Check required fields before confidence. E4 repeats D1 and needs a duplicate check.",
    ),
  },
  "ai-research": {
    question: msg("Match runs by seed. Which seed cannot be used for a paired comparison yet?"),
    choices: ["44", "33", "11"],
    answer: 0,
    reason: msg(
      "Seed 44 lacks a run without context. Including its 0.92 only on the full side would mix a change in seeds with the effect of context.",
    ),
  },
  "ai-design-content": {
    question: msg("Which rewrite changes a deadline even though the tone stays the same?"),
    choices: ["B2 · A", "B1 · B", "B3 · A"],
    answer: 1,
    reason: msg(
      "B1 version B changes 14 days to 30. B2 version A changes tone instead. Check facts and tone separately, then read for meaning.",
    ),
  },
};
