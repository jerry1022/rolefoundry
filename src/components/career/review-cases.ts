import { msg } from "../../lib/i18n";
import type { PracticeCase } from "../../modules/learning/role-practice";
import type { Decision } from "./practice-decisions";

// Original, fictional cases. The first decision and this second exercise are scored separately.
export const reviewCases = {
  "late-events": {
    scenario: msg(
      "A batch contains 60 IDs. A retry brings 12 rows, including 9 IDs already stored and 3 distinct new IDs. How many IDs should remain after deduplication?",
    ),
    options: [msg("63 distinct IDs"), msg("72 distinct IDs")],
    supported: 0,
    reasoning: msg(
      "Only three IDs are new. Count distinct IDs after the retry and compare the result with 60 + 3.",
    ),
  },
  reconcile: {
    scenario: msg(
      "You need one row per order. A $40 order has two shipment records. After joining, the report sums it as $80. Which change preserves the order total?",
    ),
    options: [
      msg("Divide every order total by two"),
      msg("Group shipments by order before joining"),
    ],
    supported: 1,
    reasoning: msg(
      "Shipment counts vary. A single shipment summary per order prevents repeating its price. Verify the total against the orders table.",
    ),
  },
  throughput: {
    scenario: msg(
      "A queue starts with 90 tasks. Every minute 40 arrive and 55 finish. At constant rates, how long until the queue clears?",
    ),
    options: [msg("6 minutes"), msg("Less than 2 minutes")],
    supported: 0,
    reasoning: msg(
      "The queue shrinks by 15 tasks per minute. Divide 90 by 15 and check that the arrival rate stays stable.",
    ),
  },
  "review-queue": {
    scenario: msg(
      "You sampled 20 unflagged requests and found two missed violations. Your teammate calls this a 10% miss rate across all requests. What can you report?",
    ),
    options: [
      msg("Exactly 10% of all requests were missed"),
      msg("Two misses in the 20 reviewed requests"),
    ],
    supported: 1,
    reasoning: msg(
      "The sample excludes flagged requests. State the group and sample size before discussing a wider estimate.",
    ),
  },
  support: {
    scenario: msg(
      "Last week 6 of 60 tickets reopened. This week 8 of 160 reopened. What happened to the reopen rate?",
    ),
    options: [msg("It rose because two more tickets reopened"), msg("It fell from 10% to 5%")],
    supported: 1,
    reasoning: msg(
      "Divide by each week’s ticket count. The rate fell by five percentage points even though the count rose.",
    ),
  },
  conflict: {
    scenario: msg(
      "A handbook has expired and its replacement is awaiting approval. Only current approved rules may be quoted. How should the assistant respond?",
    ),
    options: [
      msg("Flag the missing authority and request a review"),
      msg("Quote the expired handbook until the draft is approved"),
    ],
    supported: 0,
    reasoning: msg(
      "Neither source meets both conditions. Record the missing approval or effective date and ask the policy owner.",
    ),
  },
  undo: {
    scenario: msg(
      "Everyone finds Undo. In 4 of 10 trials it restores the text but loses the original image. What should you investigate first?",
    ),
    options: [
      msg("Whether the saved state includes the image"),
      msg("Whether the button needs a brighter color"),
    ],
    supported: 0,
    reasoning: msg(
      "The failure occurs after activation. Compare the image reference before the edit and after restoring.",
    ),
  },
  formats: {
    scenario: msg(
      "A launch requires captions in every export. The preview shows captions, but the downloaded vertical video has none. Which check decides readiness?",
    ),
    options: [
      msg("Review the editor preview again"),
      msg("Play each exported file on its target device"),
    ],
    supported: 1,
    reasoning: msg(
      "Viewers receive the exports. Fix the vertical version and verify captions on the delivered files.",
    ),
  },
  voice: {
    scenario: msg(
      "Everyone saw version A first and B second. More people preferred A. How would you test whether order affected the result?",
    ),
    options: [
      msg("Randomly assign viewers to A–B or B–A"),
      msg("Repeat the same order with more viewers"),
    ],
    supported: 0,
    reasoning: msg(
      "Vary the order while keeping the versions and question fixed. Compare preferences across the two groups.",
    ),
  },
} satisfies Record<
  PracticeCase["id"],
  { scenario: string; options: readonly [string, string]; supported: Decision; reasoning: string }
>;
