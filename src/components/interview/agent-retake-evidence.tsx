import { useRef, useState } from "react";
import {
  agentEvaluationCases,
  agentEvaluationLabels,
  agentInterviewPrompt,
  agentTraceCheckpointMaxBytes,
  agentTraceScore,
  parseAgentTraceCheckpoint,
  type AgentTraceAnswers,
} from "@/lib/agent-evaluation-cases";
import { useI18n } from "@/lib/i18n";
import { agentEvaluationPracticeHref } from "@/modules/learning/course-links";
import { WorksheetCheckpointFile } from "../learning/worksheet-checkpoint-file";
import { GuardedLink as Link } from "../ui/navigation-guard";

export type AgentRetakeEvidence = {
  checkpoint: AgentTraceAnswers | null;
  onRead: (checkpoint: AgentTraceAnswers | null) => void;
};

export function InterviewAgentRetakeEvidence({
  checkpoint,
  onRead,
  reflection = false,
}: AgentRetakeEvidence & { reflection?: boolean }) {
  const { t, fmt } = useI18n();
  const summary = useRef<HTMLElement>(null);
  const [initiallyOpen] = useState(() => reflection && Boolean(checkpoint));
  return (
    <details className="learning-rag-checkpoint" open={initiallyOpen}>
      <summary ref={summary}>{t("Refer to your agent trace results")}</summary>
      <p>
        {reflection
          ? t("Compare the trace review with both answers. The file stays in this tab.")
          : t(
              "Open the trace checkpoint to refer to your results while you answer. The file stays in this tab.",
            )}
      </p>
      <p>
        <Link
          href={agentEvaluationPracticeHref}
          target="_blank"
          rel="noopener noreferrer"
          prefetch={false}
        >
          {t("Practice evaluating AI agents")}
          <span className="sr-only"> · {t("Opens in a new tab")}</span>
        </Link>
      </p>
      <WorksheetCheckpointFile
        parse={parseAgentTraceCheckpoint}
        maxBytes={agentTraceCheckpointMaxBytes}
        onRead={onRead}
      />
      {checkpoint && (
        <>
          <p role="status">
            {t("{correct} of {total} trace labels match the rubric.", {
              correct: fmt.number(agentTraceScore(checkpoint)),
              total: fmt.number(agentEvaluationCases.length),
            })}
          </p>
          <ol>
            {agentEvaluationCases.map(({ id, expected, explanation }, index) => {
              const choice = checkpoint[id];
              return (
                <li key={id}>
                  <strong>{t("Trace {number}", { number: fmt.number(index + 1) })}</strong>
                  {choice && (
                    <p>
                      {t("Your selection: {label}", { label: t(agentEvaluationLabels[choice]) })}
                    </p>
                  )}
                  <p>
                    {t("Rubric: {decision}", { decision: t(agentEvaluationLabels[expected]) })} ·{" "}
                    {t(explanation)}
                  </p>
                </li>
              );
            })}
          </ol>
          <p>{t(agentInterviewPrompt)}</p>
          <button
            type="button"
            className="button secondary"
            onClick={() => {
              onRead(null);
              summary.current?.focus();
            }}
          >
            {t("Clear worksheet reference")}
          </button>
        </>
      )}
    </details>
  );
}
