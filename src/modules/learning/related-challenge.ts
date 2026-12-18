import { challenges, type InterviewChallenge } from "./interview-challenges";

type Topic = InterviewChallenge["slug"];
type Requirement = { text: string; skills: readonly string[] };

// Word boundaries exclude names such as IPython and Pythonista, but allow CJK adjacency.
export const pythonMention = /(?<![a-z0-9_])python(?:[23](?:\.[0-9]+)*)?(?![a-z0-9_])/iu;

export function mentionsChallengeSkill(topic: Topic, requirement: Requirement) {
  const text = requirement.text.normalize("NFKC");
  switch (topic) {
    case "python-retries":
      return requirement.skills.includes("python") || pythonMention.test(text);
    case "rag-citations":
      return (
        requirement.skills.includes("rag") ||
        /\brag\b|\bretrieval[- ]augmented generation\b|檢索增強生成|検索拡張生成/i.test(text)
      );
    case "prompt-testing":
      return (
        requirement.skills.includes("prompting") ||
        /\bprompts\b|\bprompt[- ](?:engineering|testing|design|evaluation|optimization|iteration|templates?)\b|提示詞|プロンプト/i.test(
          text,
        )
      );
    case "llm-latency": {
      // Exclude statistical inference and unrelated references such as network latency.
      const serving = text.replace(/\b(?:causal|statistical|bayesian) inference\b/gi, "");
      return (
        /\bvllm\b|\btime[- ]to[- ]first[- ]token\b|\bttft\b|\b(?:model|llm) (?:serving )?latency\b|\b(?:real[- ]time|model|llm|gpu|neural network) inference\b|模型推論|模型推理|モデル推論|LLM\s*(?:推論|推理|延遲|遅延)/i.test(
          serving,
        ) ||
        (/\b(?:llms?|transformers?|models?|pytorch|ml|gpus?)\b/i.test(serving) &&
          /\binference\b/i.test(serving))
      );
    }
  }
}

export function relatedChallenge(text: string, skills: readonly string[] = []) {
  return challenges.find(({ slug }) => mentionsChallengeSkill(slug, { text, skills }));
}
