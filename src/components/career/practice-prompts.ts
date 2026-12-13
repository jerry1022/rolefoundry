import { msg } from "../../lib/i18n";
import type { PracticeCase } from "@/modules/learning/role-practice";
export const prompts = {
  "late-events": {
    label: msg("Late data"),
    question: msg(
      "An event arrives a day late. How would you update yesterday’s recommendation features without counting it twice?",
    ),
    follow: msg("The same batch is delivered again. What should stay unchanged?"),
    example: msg(
      "Name a stable event key. Compare the unique event count and feature values before and after a second replay.",
    ),
  },
  reconcile: {
    label: msg("Two totals"),
    question: msg(
      "Two dashboards report different numbers of active policies. Where do you start?",
    ),
    follow: msg("Both teams use the same definition. How would you isolate the first difference?"),
    example: msg(
      "Align the cutoff time and status rules. Trace a mismatched policy ID through each join and check for duplicate keys.",
    ),
  },
  throughput: {
    label: msg("Traffic spike"),
    question: msg(
      "Event traffic rises tenfold. How would you find the bottleneck and check for missing records?",
    ),
    follow: msg("You can increase capacity at only one stage. What evidence guides that choice?"),
    example: msg(
      "Compare backlog growth at each stage. Reconcile input and output by time window, accounting for retries.",
    ),
  },
  "review-queue": {
    label: msg("Human review"),
    question: msg(
      "A model flags fewer harmless cases but misses more real issues. Which cases would you send to a reviewer?",
    ),
    follow: msg("You have only 20 reviews per day. How will you detect new types of misses?"),
    example: msg(
      "Reserve part of the review budget for random samples. Compare miss rates by impact before changing the threshold.",
    ),
  },
  support: {
    label: msg("Support tickets"),
    question: msg(
      "The same support question arrives every day. Which steps could an agent handle, and when should a person take over?",
    ),
    follow: msg("The same person reopens the ticket tomorrow. What did your success measure miss?"),
    example: msg(
      "Separate routine guidance from changes requiring approval. Track reopened tickets as well as time saved.",
    ),
  },
  conflict: {
    label: msg("Conflicting sources"),
    question: msg(
      "Two internal guides disagree. What should an assistant show the employee, and who resolves the conflict?",
    ),
    follow: msg("The newer document is still a draft. How would that change your answer?"),
    example: msg(
      "Check approval status and scope. Cite the conflict, pause any affected action and route it to the document owner.",
    ),
  },
  undo: {
    label: msg("Undo an AI edit"),
    question: msg(
      "An AI suggestion looks plausible but changes a fact. How would you help someone compare, correct and undo it?",
    ),
    follow: msg("How would you test the design on a narrow phone screen?"),
    example: msg(
      "Show the changed phrase and preserve the original. Test whether people spot a changed number and can restore it.",
    ),
  },
  formats: {
    label: msg("Three formats"),
    question: msg(
      "Adapt a short video to three screen formats. How would you preserve the message and brand identity?",
    ),
    follow: msg("The vertical cut hides the offer terms. What do you change before release?"),
    example: msg(
      "Identify text that must remain visible. Test each crop with playback controls visible and compare recognition with the original.",
    ),
  },
  voice: {
    label: msg("Brand voice"),
    question: msg(
      "Generated visuals use the right colors but feel off-brand. How would you help reviewers agree on what to keep?",
    ),
    follow: msg("Two reviewers still disagree. Which audience test could settle the decision?"),
    example: msg(
      "Contrast two approved examples with one rejected example. Define the intended audience reaction and test it without revealing the author.",
    ),
  },
} satisfies Record<
  PracticeCase["id"],
  { label: string; question: string; follow: string; example: string }
>;
