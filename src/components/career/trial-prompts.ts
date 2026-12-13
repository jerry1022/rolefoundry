import type { CareerPathId } from "@/lib/career-paths";
import { msg } from "@/lib/i18n";
type Prompts = {
  setup: string;
  variants: [string, string];
  metrics: [string, string];
  interview: string;
};
export const trialPrompts: Record<CareerPathId, Prompts> = {
  "ai-llm-applications": {
    setup: msg("Correct just one retrieved passage. Leave the answer unchanged."),
    variants: [msg("Fix Q3"), msg("Fix Q5")],
    metrics: [msg("Correct passages"), msg("Supported correct answers")],
    interview: msg(
      "Why does fixing Q5 improve retrieval without increasing the number of supported answers?",
    ),
  },
  "machine-learning": {
    setup: msg("Move the alert threshold from 0.50."),
    variants: ["0.40", "0.65"],
    metrics: [msg("Missed churn cases"), msg("False alarms")],
    interview: msg(
      "Which threshold would you choose if missing a customer costs more than an unnecessary call?",
    ),
  },
  "data-analytics-science": {
    setup: msg("Add one conversion event to B. Choose who converted."),
    variants: [msg("V4 again"), msg("V5 for the first time")],
    metrics: [msg("B per event (%)"), msg("B per visitor (%)")],
    interview: msg(
      "How would you show the team that repeated conversions and new customers tell different stories?",
    ),
  },
  "data-engineering": {
    setup: msg(
      "Insert a conflicting shop order O2 with revision 2 and 9 units. The first row wins ties.",
    ),
    variants: [msg("Insert last"), msg("Insert first")],
    metrics: [msg("Distinct orders"), msg("Total units")],
    interview: msg(
      "If order counts stay the same, what else would you check before trusting a replay?",
    ),
  },
  "mlops-platform": {
    setup: msg("Move one candidate request between latency buckets."),
    variants: [msg("360 → 60 ms"), msg("60 → 360 ms")],
    metrics: [msg("Mean (ms)"), msg("p95 (ms)")],
    interview: msg(
      "Would you launch if a single request could change the decision? What larger sample would you collect?",
    ),
  },
  "computer-vision-edge": {
    setup: msg("Move the defect threshold from 0.50 for all frames."),
    variants: ["0.40", "0.65"],
    metrics: [msg("Missed defects"), msg("False alarms")],
    interview: msg("Which frames would you inspect before choosing a threshold for dim light?"),
  },
  "ai-product-consulting": {
    setup: msg("Include all five tickets. The original estimate assumes zero time for rework."),
    variants: [msg("6 min per rework"), msg("12 min per rework")],
    metrics: [msg("Rework (min)"), msg("Net time saved (min)")],
    interview: msg("How much rework per urgent ticket would erase all time savings?"),
  },
  "ai-automation-operations": {
    setup: msg("Change the 0.90 confidence threshold. Remove duplicates and require an amount."),
    variants: ["0.60", "0.95"],
    metrics: [msg("Ready for routine review"), msg("Needs manual review")],
    interview: msg("Which document always needs a person, even at the lower threshold? Why?"),
  },
  "ai-research": {
    setup: msg("Supply a hypothetical accuracy for seed 44 without context."),
    variants: ["0.86", "0.99"],
    metrics: [msg("Paired seeds"), msg("Mean gain with context (percentage points)")],
    interview: msg(
      "Can the sign of the average change? What should you report about the missing run?",
    ),
  },
  "ai-design-content": {
    setup: msg("Start with all six rewrites. Inspect three from one version."),
    variants: [msg("Version A"), msg("Version B")],
    metrics: [msg("Changed deadlines"), msg("Changed tones")],
    interview: msg("When is a change in tone acceptable, and which facts must stay fixed?"),
  },
};
