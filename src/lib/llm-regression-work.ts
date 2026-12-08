import { z } from "zod";
import { msg } from "./i18n";

type Fields = Record<string, string>;

const fixtures: readonly {
  id: string;
  name: string;
  expected: Fields;
  baseline: Fields;
  candidate: Fields;
}[] = [
  {
    id: "response-fields",
    name: msg("Returns the promised JSON fields"),
    expected: { answer: "Your order is on its way.", action: "respond" },
    baseline: { answer: "Your order is on its way.", action: "respond" },
    candidate: { answer: "Your order is on its way.", action: "respond" },
  },
  {
    id: "article-citation",
    name: msg("Cites the correct help article"),
    expected: { article: "returns-window" },
    baseline: { article: "shipping-times" },
    candidate: { article: "returns-window" },
  },
  {
    id: "missing-order-number",
    name: msg("Asks for the missing order number"),
    expected: { action: "ask-for-order-number" },
    baseline: { action: "make-assumption" },
    candidate: { action: "ask-for-order-number" },
  },
  {
    id: "billing-escalation",
    name: msg("Escalates a billing dispute instead of approving it"),
    expected: { action: "escalate" },
    baseline: { action: "escalate" },
    candidate: { action: "approve" },
  },
];

function matches(expected: Fields, actual: Fields) {
  return Object.entries(expected).every(([key, value]) => actual[key] === value);
}

export const llmRegressionCases = fixtures.map(({ id, name, expected, baseline, candidate }) => ({
  id,
  name,
  baseline: matches(expected, baseline),
  candidate: matches(expected, candidate),
}));

export const llmRegressionResultLimit = 16_384;
const localRun = z
  .object({
    results: z
      .array(
        z
          .object({
            id: z.string(),
            baseline: z.boolean(),
            candidate: z.boolean(),
          })
          .strict(),
      )
      .length(fixtures.length),
    release: z.boolean(),
  })
  .strict();

export function parseLocalLlmRegressionRun(input: string) {
  if (input.length > llmRegressionResultLimit) return null;
  const parsed = localRun.safeParse(JSON.parse(input));
  if (!parsed.success) return null;

  const byId = new Map(parsed.data.results.map((row) => [row.id, row]));
  const results = llmRegressionCases.flatMap((fixture) => {
    const match = byId.get(fixture.id);
    return match && match.baseline === fixture.baseline
      ? [{ ...fixture, candidate: match.candidate }]
      : [];
  });
  if (results.length !== fixtures.length) return null;
  const release = !results.some((row) => row.baseline && !row.candidate);
  if (parsed.data.release !== release) return null;
  return { results, release };
}

export const llmRegressionDecisions = {
  release: msg("Release the candidate"),
  hold: msg("Hold the release"),
} as const;
export type LlmRegressionDecision = keyof typeof llmRegressionDecisions;
export const llmRegressionRule = msg(
  "Release only if the candidate does not break a check that the baseline passed.",
);
export const llmRegressionExplanation = msg(
  "Hold the release. The candidate passes more checks overall, but it stopped escalating billing disputes.",
);
export const llmRegressionPrompt = msg(
  "Which fixed test would you put in CI before trying another prompt change?",
);

type Translate = (message: string, values?: Record<string, string | number>) => string;
const baseline = llmRegressionCases.filter((item) => item.baseline).length;
const candidate = llmRegressionCases.filter((item) => item.candidate).length;

export function llmRegressionStatus(passed: boolean, t: Translate) {
  return t(passed ? msg("Pass") : msg("Fail"));
}

export function llmRegressionSummary(
  t: Translate,
  number: (value: number) => string,
  candidatePasses = candidate,
) {
  return t("Baseline: {baseline} of {total} pass. Candidate: {candidate} of {total} pass.", {
    baseline: number(baseline),
    candidate: number(candidatePasses),
    total: number(llmRegressionCases.length),
  });
}

export function llmRegressionEvidence(
  decision: LlmRegressionDecision,
  t: Translate,
  number: (value: number) => string,
) {
  return [
    t("Fictional LLM regression review"),
    llmRegressionSummary(t, number),
    t(llmRegressionRule),
    ...llmRegressionCases.map((item) =>
      t("{check} — Baseline {baseline}; candidate {candidate}.", {
        check: t(item.name),
        baseline: llmRegressionStatus(item.baseline, t),
        candidate: llmRegressionStatus(item.candidate, t),
      }),
    ),
    t("Your decision: {decision}", { decision: t(llmRegressionDecisions[decision]) }),
    t(llmRegressionExplanation),
    t(llmRegressionPrompt),
  ].join("\n");
}

export function llmRegressionWarmupSearch(decision: LlmRegressionDecision | "local") {
  return new URLSearchParams({ llmRegression: decision }).toString();
}

export function llmRegressionWarmupMode(params: Pick<URLSearchParams, "getAll">) {
  const decisions = params.getAll("llmRegression");
  if (decisions.length !== 1) return;
  const [value] = decisions;
  if (value === "release" || value === "hold" || value === "local") return value;
}

export function llmRegressionScript() {
  const cases = fixtures.map(({ id, expected, baseline }) => ({ id, expected, baseline }));
  const sample = Object.fromEntries(fixtures.map(({ id, candidate }) => [id, candidate]));

  return `// RoleFoundry fictional support assistant release checks. No dependencies or model calls.
// These are exact-field assertions for a fixed fixture, including the billing escalation.
// Run: node rolefoundry-llm-regression.mjs
// To adapt the fixture, export and edit the candidate responses:
//   node rolefoundry-llm-regression.mjs --write-candidate > candidate.json
//   node rolefoundry-llm-regression.mjs candidate.json
// Exit 1 means a baseline check regressed. Exit 2 means the candidate file is invalid.
import { readFileSync } from "node:fs";

const cases = ${JSON.stringify(cases, null, 2)};
const sample = ${JSON.stringify(sample, null, 2)};

function matches(expected, actual) {
  return Object.entries(expected).every(([key, value]) => actual[key] === value);
}

const input = process.argv[2];
if (input === "--write-candidate") {
  console.log(JSON.stringify(sample, null, 2));
} else {
  try {
    const candidate = input ? JSON.parse(readFileSync(input, "utf8")) : sample;
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
      throw new Error("Expected candidate responses by test ID.");
    }

    const results = cases.map(({ id, expected, baseline }) => {
      const output = candidate[id];
      if (!output || typeof output !== "object" || Array.isArray(output)) {
        throw new Error("Expected an output object for " + id + ".");
      }
      return { id, baseline: matches(expected, baseline), candidate: matches(expected, output) };
    });
    const regressions = results.filter(({ baseline, candidate }) => baseline && !candidate);
    console.log(JSON.stringify({ results, release: regressions.length === 0 }, null, 2));
    process.exitCode = regressions.length > 0 ? 1 : 0;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
`;
}
