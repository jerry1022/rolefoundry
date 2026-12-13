import type { CareerPathId } from "@/lib/career-paths";
import { msg } from "@/lib/i18n";
type Prompts = {
  setup: string;
  method: string;
  variants: [string, string];
  metrics: [string, string];
  interview: string;
  hints: [string, string];
};
export const trialPrompts: Record<CareerPathId, Prompts> = {
  "ai-llm-applications": {
    method: msg(
      "Six answers were checked against a policy. One retrieved passage was corrected while the generated answers stayed fixed.",
    ),
    hints: [
      msg("Q3 already said 7 days. The new passage backs it up, so both counts rise."),
      msg(
        "Q5 still says 14 days. The passage now says 7, so check the answer generation step next.",
      ),
    ],
    setup: msg("Correct just one retrieved passage. Leave the answer unchanged."),
    variants: [msg("Fix Q3"), msg("Fix Q5")],
    metrics: [msg("Correct passages"), msg("Supported correct answers")],
    interview: msg(
      "Why does fixing Q5 improve retrieval without increasing the number of supported answers?",
    ),
  },
  "machine-learning": {
    method: msg(
      "The same eight customer scores were used to compare a churn alert threshold of 0.50 with an alternative.",
    ),
    hints: [
      msg(
        "At 0.40 you catch C5. C2 still triggers a false alarm. Estimate the cost of calling C2.",
      ),
      msg("At 0.65 you avoid calling C2 but still miss C5. Compare this with the lower threshold."),
    ],
    setup: msg("Move the alert threshold from 0.50."),
    variants: ["0.40", "0.65"],
    metrics: [msg("Missed churn cases"), msg("False alarms")],
    interview: msg(
      "Which threshold would you choose if missing a customer costs more than an unnecessary call?",
    ),
  },
  "data-analytics-science": {
    method: msg(
      "Variant B had four events from three visitors. One extra conversion was counted by event and by unique visitor.",
    ),
    hints: [
      msg(
        "V4 already converted. The event rate rises to 60% while just one of three visitors converted.",
      ),
      msg(
        "V5 adds a second converting visitor. Compare two of three visitors with three of five events.",
      ),
    ],
    setup: msg("Add one conversion event to B. Choose who converted."),
    variants: [msg("V4 again"), msg("V5 for the first time")],
    metrics: [msg("B per event (%)"), msg("B per visitor (%)")],
    interview: msg(
      "How would you show the team that repeated conversions and new customers tell different stories?",
    ),
  },
  "data-engineering": {
    method: msg(
      "Two rows report different quantities for revision 2 of order O2. The import keeps the first row when revisions tie.",
    ),
    hints: [
      msg(
        "The existing 4 units win the tie. Reversing the input would expose a conflict hidden by the unchanged total.",
      ),
      msg(
        "The new 9 units win the tie. The extra 5 units come from row order alone. Decide how to flag conflicting revisions.",
      ),
    ],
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
    method: msg(
      "One of 20 request times was changed to test whether p95 still met a 250 ms latency budget.",
    ),
    hints: [
      msg("The 19th of 20 requests now takes 60 ms. One slower request remains beyond p95."),
      msg(
        "Three requests now take 360 ms. The mean rises even though p95 stays above the 250 ms limit.",
      ),
    ],
    setup: msg("Move one candidate request between latency buckets."),
    variants: [msg("360 → 60 ms"), msg("60 → 360 ms")],
    metrics: [msg("Mean (ms)"), msg("p95 (ms)")],
    interview: msg(
      "Would you launch if a single request could change the decision? What larger sample would you collect?",
    ),
  },
  "computer-vision-edge": {
    method: msg("The defect threshold was moved from 0.50 on four bright and four dim frames."),
    hints: [
      msg(
        "You catch F6, but F4 and F7 become false alarms. Compare bright and dim frames separately.",
      ),
      msg(
        "Both dim defects, F5 and F6, are missed. Zero false alarms alone cannot establish reliability.",
      ),
    ],
    setup: msg("Move the defect threshold from 0.50 for all frames."),
    variants: ["0.40", "0.65"],
    metrics: [msg("Missed defects"), msg("False alarms")],
    interview: msg("Which frames would you inspect before choosing a threshold for dim light?"),
  },
  "ai-product-consulting": {
    method: msg(
      "Five support tickets saved 14 minutes before rework. Two urgent tickets required another pass.",
    ),
    hints: [
      msg(
        "Two fixes take 12 of the 14 minutes saved. One more minute per fix would erase the gain.",
      ),
      msg(
        "Rework takes 24 minutes, so the pilot costs 10 extra minutes. The break-even point is 7 minutes per urgent ticket.",
      ),
    ],
    setup: msg("Include all five tickets. The original estimate assumes zero time for rework."),
    variants: [msg("6 min per rework"), msg("12 min per rework")],
    metrics: [msg("Rework (min)"), msg("Net time saved (min)")],
    interview: msg("How much rework per urgent ticket would erase all time savings?"),
  },
  "ai-automation-operations": {
    method: msg(
      "Four distinct invoices were routed after removing a duplicate. The test changed the 0.90 threshold while still requiring an amount.",
    ),
    hints: [
      msg(
        "D3 passes at 0.60. D2 lacks an amount even with 0.99 confidence, so a person must check it.",
      ),
      msg("Only D1 passes. D4 falls below 0.95, and the missing amount still blocks D2."),
    ],
    setup: msg("Change the 0.90 confidence threshold. Remove duplicates and require an amount."),
    variants: ["0.60", "0.95"],
    metrics: [msg("Ready for routine review"), msg("Needs manual review")],
    interview: msg("Which document always needs a person, even at the lower threshold? Why?"),
  },
  "ai-research": {
    method: msg(
      "Three paired runs measured the gain from context. The fourth run uses a hypothetical accuracy without context.",
    ),
    hints: [
      msg(
        "The hypothetical fourth pair adds 6 percentage points to the sum. Keep that estimate separate from observed results.",
      ),
      msg(
        "The assumed fourth difference is −7 percentage points. It flips the mean below zero. Only three pairs were observed.",
      ),
    ],
    setup: msg("Supply a hypothetical accuracy for seed 44 without context."),
    variants: ["0.86", "0.99"],
    metrics: [msg("Paired seeds"), msg("Mean gain with context (percentage points)")],
    interview: msg(
      "Can the sign of the average change? What should you report about the missing run?",
    ),
  },
  "ai-design-content": {
    method: msg(
      "Six rewrites were checked against their briefs, then one version was examined across all three briefs.",
    ),
    hints: [
      msg("A keeps every deadline. B2 shifts from warm to formal, so check the intended audience."),
      msg(
        "B keeps the tones but changes B1 from 14 to 30 days. Check the deadline against the brief before publishing.",
      ),
    ],
    setup: msg("Start with all six rewrites. Inspect three from one version."),
    variants: [msg("Version A"), msg("Version B")],
    metrics: [msg("Changed deadlines"), msg("Changed tones")],
    interview: msg("When is a change in tone acceptable, and which facts must stay fixed?"),
  },
};

export function interviewQuestion(id: CareerPathId, index: 0 | 1) {
  if (id === "ai-llm-applications" && index === 0)
    return msg("Why does Q3 now count as supported even though its answer stayed the same?");
  return trialPrompts[id].interview;
}
