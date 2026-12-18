import type { PublishedJob } from "../jobs/model";
import {
  hasUsablePublicSource,
  headlineEmployerCheck,
  latestSourceCheck,
} from "../jobs/source-checks";
import type { InterviewChallenge } from "./interview-challenges";
import { mentionsChallengeSkill } from "./related-challenge";

type Topic = InterviewChallenge["slug"];

export const openingKeywords = {
  "rag-citations": "rag",
  "prompt-testing": "prompt",
  "llm-latency": "inference",
  "python-retries": "python",
} as const satisfies Record<Topic, string>;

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
