import type { CareerPathId } from "./career-paths";
import { msg } from "./i18n";

export const briefs: Record<CareerPathId, { title: string; task: string }> = {
  "ai-llm-applications": {
    title: msg("Flag unsupported answers"),
    task: msg(
      "Check whether a correct-looking answer actually had supporting text. Add one case where the assistant refuses despite having the right passage.",
    ),
  },
  "machine-learning": {
    title: msg("Compare churn alerts"),
    task: msg(
      "Compare a model with a baseline that never predicts churn. Try a threshold of 0.40 and explain the trade-off between misses and false alarms.",
    ),
  },
  "data-analytics-science": {
    title: msg("Audit conversion rates"),
    task: msg(
      "Compare events and unique visitors as denominators. Add a repeat conversion and explain why the ranking might change.",
    ),
  },
  "data-engineering": {
    title: msg("Replay an order import"),
    task: msg(
      "Load a batch twice and keep the latest revision per source and order. Add two conflicting rows with the same revision. How should you handle them?",
    ),
  },
  "mlops-platform": {
    title: msg("Check a latency budget"),
    task: msg(
      "Use nearest-rank p95 with a 250 ms limit. Move one slow request to the fastest bucket and explain how sample size affects the decision.",
    ),
  },
  "computer-vision-edge": {
    title: msg("Inspect missed defects"),
    task: msg(
      "Compare bright and dim scenes. Try 0.40 instead of 0.50 and report missed defects, false alarms and the slowest frame.",
    ),
  },
  "ai-product-consulting": {
    title: msg("Scope a support pilot"),
    task: msg(
      "Include human review time. Assume each rework adds six minutes. Would you include urgent requests in the pilot?",
    ),
  },
  "ai-automation-operations": {
    title: msg("Route invoice exceptions"),
    task: msg(
      "Trace a missing amount and a duplicate. Add a corrected document and design a rule for reopening a review.",
    ),
  },
  "ai-research": {
    title: msg("Pair experiment runs"),
    task: msg(
      "Compare runs sharing a random seed and report the unpaired one. Add its missing result and see whether your conclusion changes.",
    ),
  },
  "ai-design-content": {
    title: msg("Review AI rewrites"),
    task: msg(
      "Compare two versions for changed facts or tone. Add a rewrite that passes both checks but still changes the meaning.",
    ),
  },
};
