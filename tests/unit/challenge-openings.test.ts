import { expect, it } from "vitest";
import { exampleOpening } from "../support/example-opening";
import {
  mentionsChallengeSkill,
  challengeOpenings,
} from "../../src/modules/learning/challenge-openings";

it("requires evidence in an individual requirement, not a loose catalog substring", () => {
  const item = (text: string, skills: string[] = []) => ({ text, skills });
  expect(mentionsChallengeSkill("rag-citations", item("Experience in storage management"))).toBe(
    false,
  );
  expect(mentionsChallengeSkill("rag-citations", item("RAG/LLM workflows"))).toBe(true);
  expect(mentionsChallengeSkill("rag-citations", item("検索拡張生成の経験"))).toBe(true);
  expect(
    mentionsChallengeSkill("rag-citations", item("Ground answers in retrieval", ["rag"])),
  ).toBe(true);
  expect(mentionsChallengeSkill("prompt-testing", item("Prompt responses to customers"))).toBe(
    false,
  );
  expect(mentionsChallengeSkill("prompt-testing", item("提示詞評估"))).toBe(true);
  expect(mentionsChallengeSkill("llm-latency", item("Causal inference or LLM reporting"))).toBe(
    false,
  );
  expect(mentionsChallengeSkill("llm-latency", item("Network latency"))).toBe(false);
  expect(
    mentionsChallengeSkill("llm-latency", item("Optimize PyTorch inference performance")),
  ).toBe(true);
});

it("keeps original requirement indices and skips expired, demo and withdrawn examples", () => {
  const now = Date.parse("2026-12-12T00:00:00Z");
  const original = exampleOpening();
  const job = exampleOpening({
    sources: [{ ...original.sources[0], lastValidatedAt: "2026-12-01T00:00:00Z" }],
    requirements: [
      { ...original.requirements[0], text: "Experience with RAG", priority: "preferred" },
      original.requirements[0],
      { ...original.requirements[0], text: "Develop a RAG system" },
    ],
  });
  const demo = { ...job, sources: [{ ...job.sources[0], isDemo: true }] };
  const retired = { ...job, expiresAt: new Date(now - 1).toISOString() };
  const unknown = { ...job, sources: [{ ...job.sources[0], freshness: "uncertain" as const }] };
  const removed = exampleOpening({
    ...job,
    sources: [
      {
        ...job.sources[0],
        employerCheck: { status: "not-listed", checkedAt: "2026-12-11T00:00:00Z" },
      },
    ],
  });
  const examples = challengeOpenings("rag-citations", [retired, demo, unknown, removed, job], now);
  expect(examples).toEqual([
    { job, index: 2, requirement: job.requirements[2], checked: job.sources[0].lastValidatedAt },
  ]);
});
