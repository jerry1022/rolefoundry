import { msg } from "../../lib/i18n";
import type { PracticeCase, PracticePath } from "@/modules/learning/role-practice";

export type Decision = 0 | 1;
type Exercise = {
  scenario: string;
  options: readonly [string, string];
  supported: Decision;
  reasoning: string;
};

// Fictional practice data. Nothing here describes an employer's actual systems.
export const decisions = {
  "late-events": {
    scenario: msg(
      "After a replay, rows rise from 100 to 104. There are still 100 distinct event IDs. What changed?",
    ),
    options: [msg("Four new event IDs arrived"), msg("Four rows now repeat an ID")],
    supported: 1,
    reasoning: msg(
      "104 rows minus 100 distinct IDs leaves four extra rows. Check whether they changed the feature values before trusting the replay.",
    ),
  },
  reconcile: {
    scenario: msg(
      "Both reports start with the same 80 policies. After a join, one has 86 rows and still just 80 policy IDs. What should you check first?",
    ),
    options: [msg("Multiple matches per policy"), msg("Six newly issued policies")],
    supported: 0,
    reasoning: msg(
      "The join added rows without increasing the ID count. Group by policy ID and inspect the matches before changing the business definition.",
    ),
  },
  throughput: {
    scenario: msg(
      "In one minute the parser handles all 900 arrivals. The writer receives 900 and saves 600. Where did a queue grow?",
    ),
    options: [msg("Before parsing"), msg("Before storage")],
    supported: 1,
    reasoning: msg(
      "The writer fell behind by 300 records. Check its queue and retries before calling any records lost.",
    ),
  },
  "review-queue": {
    scenario: msg(
      "You have 20 reviews. You must cover all 15 high-risk flags and check for missed cases among unflagged items. Which plan fits?",
    ),
    options: [
      msg("15 high-risk and 5 random unflagged"),
      msg("15 high-risk and 5 lower-risk flags"),
    ],
    supported: 0,
    reasoning: msg(
      "Reviewing only flags leaves misses invisible. Five random checks can uncover a missed case, but one day is too little to estimate a reliable rate.",
    ),
  },
  support: {
    scenario: msg(
      "Out of 100 comparable tickets each week, next-day reopens rose from 4 to 12. Median handling time fell from 8 to 5 minutes. Which claim holds?",
    ),
    options: [msg("Faster handling, more reopens"), msg("More problems resolved for good")],
    supported: 0,
    reasoning: msg(
      "Reopens rose by eight percentage points. Read a sample of reopened tickets before attributing the change to automation.",
    ),
  },
  conflict: {
    scenario: msg(
      "Only approved guidance may be used. A June draft says 10 days. An approved May guide says 7. What can you cite as current policy?",
    ),
    options: [msg("10 days from the newer draft"), msg("7 days from the approved guide")],
    supported: 1,
    reasoning: msg(
      "A later date does not establish approval. Cite the approved version and ask the owner when the draft takes effect.",
    ),
  },
  undo: {
    scenario: msg(
      "Eight people noticed an incorrect price. Only three restored the original without help. Which problem did you observe?",
    ),
    options: [msg("Five missed the price change"), msg("Five could not undo it alone")],
    supported: 1,
    reasoning: msg(
      "Detection worked for all eight. Watch where the other five look for undo and retest the control on a phone.",
    ),
  },
  formats: {
    scenario: msg(
      "Terms must be readable in all three cuts. The square and wide versions pass. Playback controls cover the text in portrait. What can you ship now?",
    ),
    options: [msg("Square and wide only"), msg("All three with the same caption")],
    supported: 0,
    reasoning: msg(
      "A caption cannot fix obscured text inside the video. Move the terms, then retest portrait with controls visible.",
    ),
  },
  voice: {
    scenario: msg(
      "The goal is to feel welcoming. In a blind test, 7 of 10 viewers called A welcoming and 4 of 10 said the same of B. What can you defend?",
    ),
    options: [msg("A will win with every audience"), msg("A led on this trait in this group")],
    supported: 1,
    reasoning: msg(
      "The gap is three responses in a small group. Repeat with the target audience and vary the order before changing brand guidelines.",
    ),
  },
} satisfies Record<PracticeCase["id"], Exercise>;

export const courseTasks = {
  "data-engineering": msg(
    "Trace one record through ingestion, storage and retrieval. Mark the stage where you would check your answer.",
  ),
  "ai-automation-operations": msg(
    "Explore how a workflow uses human feedback. Come back and name the step where a person should intervene.",
  ),
  "ai-design-content": msg(
    "Use the text transformation exercise to test two versions of your copy. Check which facts survive the rewrite.",
  ),
} satisfies Record<PracticePath, string>;
