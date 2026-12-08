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
