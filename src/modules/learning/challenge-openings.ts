import type { PublishedJob } from "../jobs/model";
import {
  hasUsablePublicSource,
  headlineEmployerCheck,
  latestSourceCheck,
} from "../jobs/source-checks";
import type { InterviewChallenge } from "./interview-challenges";

type Topic = InterviewChallenge["slug"];
type Requirement = Pick<PublishedJob["requirements"][number], "skills" | "text">;

export const openingKeywords = {
  "rag-citations": "rag",
  "prompt-testing": "prompt",
  "llm-latency": "inference",
} as const satisfies Record<Topic, string>;

export function mentionsChallengeSkill(topic: Topic, requirement: Requirement) {
  const text = requirement.text.normalize("NFKC");
  switch (topic) {
    case "rag-citations":
      return (
        requirement.skills.includes("rag") ||
        /\brag\b|\bretrieval[- ]augmented generation\b|檢索增強生成|検索拡張生成/i.test(text)
      );
    case "prompt-testing":
      return (
        requirement.skills.includes("prompting") ||
        /\bprompts\b|\bprompt (?:engineering|testing|design|evaluation|optimization|iteration|templates?)\b|提示詞|プロンプト/i.test(
          text,
        )
      );
    case "llm-latency": {
      // Exclude statistical inference and unrelated references such as network latency.
      const serving = text.replace(/\b(?:causal|statistical|bayesian) inference\b/gi, "");
      return (
        /\bvllm\b|\btime to first token\b|\b(?:real[- ]time|model|llm|gpu|neural network) inference\b|模型推論|モデル推論/i.test(
          serving,
        ) ||
        (/\b(?:llms?|transformers?|models?|pytorch|ml|gpus?)\b/i.test(serving) &&
          /\binference\b/i.test(serving))
      );
    }
  }
}

export function challengeOpenings(topic: Topic, jobs: readonly PublishedJob[], now: number) {
  return jobs
    .flatMap((job) => {
      if (
        !hasUsablePublicSource(job, now) ||
        job.sources.some((source) => source.isDemo) ||
        headlineEmployerCheck(job.sources)?.status === "not-listed"
      )
        return [];
      // One attributed excerpt per advertisement. Keep its index in the exact posting version.
      const matches = job.requirements.flatMap((requirement, index) =>
        mentionsChallengeSkill(topic, requirement) ? [{ requirement, index }] : [],
      );
      const example = matches.find((row) => row.requirement.priority === "mandatory") ?? matches[0];
      if (!example) return [];
      return [
        {
          job,
          ...example,
          checked: latestSourceCheck(
            job.sources.filter((source) => source.freshness === "current"),
          ),
        },
      ];
    })
    .slice(0, 3);
}
