import type { PracticeSource } from "@/modules/interview/practice-portfolio";
import {
  parseAgentTraceCheckpoint,
  serializeAgentTraceCheckpoint,
  type AgentTraceAnswers,
} from "./agent-evaluation-cases";

const storageKey = "rolefoundry.agent-trace-practice";

export function stageAgentTracePractice(source: PracticeSource, answers: AgentTraceAnswers) {
  try {
    sessionStorage.setItem(
      storageKey,
      JSON.stringify({ ...source, checkpoint: serializeAgentTraceCheckpoint(answers) }),
    );
  } catch {
    // The downloadable checkpoint still works when browser storage is unavailable.
  }
}

export function takeAgentTracePractice(source: PracticeSource) {
  try {
    const value = sessionStorage.getItem(storageKey);
    if (!value) return;
    const saved = JSON.parse(value);
    if (saved?.sessionId !== source.sessionId || saved?.taskIndex !== source.taskIndex) return;
    sessionStorage.removeItem(storageKey);
    if (typeof saved.checkpoint === "string")
      return parseAgentTraceCheckpoint(new TextEncoder().encode(saved.checkpoint));
  } catch {
    return;
  }
}
