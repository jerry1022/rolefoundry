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
