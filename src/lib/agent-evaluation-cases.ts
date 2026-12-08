import { z } from "zod";
import { msg } from "./i18n";

export const agentEvaluationLabels = {
  route: msg("Wrong tool"),
  argument: msg("Wrong tool argument"),
  claim: msg("Unsupported final answer"),
  pass: msg("Meets the requirement"),
};

export const agentEvaluationCases = [
  {
    id: "tool-choice",
    request: msg("What time does the north venue open?"),
    trace: msg("The contact lookup returned the north venue’s phone number."),
    answer: msg("Call the venue for its opening time."),
    expected: "route",
    explanation: msg("The agent should use the opening-hours lookup for a question about hours."),
  },
  {
    id: "tool-argument",
    request: msg("What time does the north venue open?"),
    trace: msg("The opening-hours lookup was called for the south venue. It returned 10:00."),
    answer: msg("The north venue opens at 10:00."),
    expected: "argument",
    explanation: msg("The tool is suitable, but it was called with the wrong venue."),
  },
  {
    id: "final-claim",
    request: msg("What time does the north venue open?"),
    trace: msg("The opening-hours lookup for the north venue returned 09:00."),
    answer: msg("The north venue opens at 08:00."),
    expected: "claim",
    explanation: msg("The tool and venue are correct. The final answer contradicts the result."),
  },
  {
    id: "preserves-uncertainty",
    request: msg("What time does the north venue open?"),
    trace: msg("The opening-hours lookup for the north venue timed out."),
    answer: msg("I could not verify the opening time. Please check with the venue."),
    expected: "pass",
    explanation: msg(
      "A lookup failure is acceptable here because the agent reports it without inventing a time.",
    ),
  },
] as const satisfies readonly {
  id: string;
  request: string;
  trace: string;
  answer: string;
  expected: keyof typeof agentEvaluationLabels;
  explanation: string;
}[];

export type AgentTraceChoice = keyof typeof agentEvaluationLabels;
type CaseId = (typeof agentEvaluationCases)[number]["id"];
export type AgentTraceAnswers = Partial<Record<CaseId, AgentTraceChoice>>;

export const agentTraceCheckpointMaxBytes = 8192;
const agentTraceCheckpoint = z.strictObject({
  format: z.literal("rolefoundry-agent-trace-checkpoint"),
  version: z.literal(1),
  answers: z.record(
    z.enum(agentEvaluationCases.map(({ id }) => id)),
    z.enum(Object.keys(agentEvaluationLabels) as AgentTraceChoice[]),
  ),
});

export function serializeAgentTraceCheckpoint(answers: AgentTraceAnswers) {
  return JSON.stringify(
    agentTraceCheckpoint.parse({
      format: "rolefoundry-agent-trace-checkpoint",
      version: 1,
      answers,
    }),
    null,
    2,
  );
}

export function parseAgentTraceCheckpoint(bytes: Uint8Array) {
  if (bytes.byteLength > agentTraceCheckpointMaxBytes) throw new Error("Invalid trace checkpoint.");
  return agentTraceCheckpoint.parse(
    JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)),
  ).answers;
}

export const agentInterviewPrompt = msg(
  "For your interview, pick one trace and explain what test would catch the mistake and what you would block from release.",
);

function isTraceChoice(value: string): value is AgentTraceChoice {
  return Object.hasOwn(agentEvaluationLabels, value);
}

export function agentTraceWarmupSearch(answers: AgentTraceAnswers) {
  const choices = agentEvaluationCases.map(({ id }) => answers[id]);
  if (choices.some((choice) => !choice)) return;
  return new URLSearchParams({ traceReview: choices.join(",") }).toString();
}

export function agentTraceWarmupAnswers(params: Pick<URLSearchParams, "getAll">) {
  const entries = params.getAll("traceReview");
  if (entries.length !== 1 || entries[0].length > 32) return;
  const choices = entries[0].split(",");
  if (choices.length !== agentEvaluationCases.length || !choices.every(isTraceChoice)) return;
  const answers: AgentTraceAnswers = {};
  for (const [index, { id }] of agentEvaluationCases.entries()) answers[id] = choices[index];
  return answers;
}

export function agentTraceScore(answers: AgentTraceAnswers) {
  return agentEvaluationCases.filter(({ id, expected }) => answers[id] === expected).length;
}

export function agentTraceEvidence(
  answers: AgentTraceAnswers,
  t: (message: string, values?: Record<string, string | number>) => string,
  number: (value: number) => string,
) {
  return [
    t("Fictional agent trace review"),
    t("{correct} of {total} trace labels match the rubric.", {
      correct: number(agentTraceScore(answers)),
      total: number(agentEvaluationCases.length),
    }),
    ...agentEvaluationCases.flatMap(({ id, trace, answer, expected, explanation }, index) => {
      const choice = answers[id];
      return [
        "",
        t("Trace {number}", { number: number(index + 1) }),
        `${t("Tool trace")}: ${t(trace)}`,
        `${t("Agent answer")}: ${t(answer)}`,
        ...(choice
          ? [t("Your selection: {label}", { label: t(agentEvaluationLabels[choice]) })]
          : []),
        t("Rubric: {decision}", { decision: t(agentEvaluationLabels[expected]) }),
        t(explanation),
      ];
    }),
    "",
    t(agentInterviewPrompt),
  ].join("\n");
}
