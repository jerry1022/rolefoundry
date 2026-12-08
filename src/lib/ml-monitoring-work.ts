import { msg } from "./i18n";

export const rolloutActions = {
  continue: msg("Keep the current rollout"),
  hold: msg("Hold the rollout and investigate"),
  rollback: msg("Roll back to the baseline"),
} as const;

export const rolloutWindows = [
  {
    id: "normal",
    observation: msg(
      "200 labeled packages. Baseline 94% correct, candidate 93%. The input mix is stable.",
    ),
    expected: "continue",
    explanation: msg("The sample is large enough and the drop is below the rollback threshold."),
  },
  {
    id: "shift",
    observation: msg(
      "20 labeled packages. Baseline 95% correct, candidate 90%. Overnight volume doubled.",
    ),
    expected: "hold",
    explanation: msg(
      "Investigate the input change and gather labels. The sample cannot support a performance decision.",
    ),
  },
  {
    id: "slice",
    observation: msg(
      "140 labeled overnight packages. Baseline 92% correct, candidate 84%. Overall accuracy looks stable.",
    ),
    expected: "rollback",
    explanation: msg(
      "The overnight group exceeds the rollback threshold even though the overall average looks stable.",
    ),
  },
] as const;

export const rolloutRule = msg(
  "Use this exercise’s rollout rule. With at least 100 labeled examples, roll back if accuracy drops by 5 percentage points or more for any tracked group. Hold and investigate when the input mix shifts and too few labels are available. Otherwise keep the current rollout.",
);

export type RolloutChoice = keyof typeof rolloutActions;
type WindowId = (typeof rolloutWindows)[number]["id"];
export type RolloutChoices = Partial<Record<WindowId, RolloutChoice>>;

function isChoice(value: string): value is RolloutChoice {
  return Object.hasOwn(rolloutActions, value);
}

export function monitoringWarmupHref(choices: RolloutChoices) {
  const selected = rolloutWindows.map(({ id }) => choices[id]);
  if (selected.some((choice) => !choice)) return undefined;
  return `/warmup/?${new URLSearchParams({ rollout: selected.join(",") })}`;
}

export function monitoringWarmupChoices(params: Pick<URLSearchParams, "getAll">) {
  const links = params.getAll("rollout");
  if (links.length !== 1 || links[0].length > 40) return undefined;
  const selected = links[0].split(",");
  if (selected.length !== rolloutWindows.length || !selected.every(isChoice)) return undefined;
  const choices: RolloutChoices = {};
  for (const [index, window] of rolloutWindows.entries()) choices[window.id] = selected[index];
  return choices;
}

export function monitoringEvidence(
  choices: RolloutChoices,
  t: (message: string, values?: Record<string, string | number>) => string,
  number: (value: number) => string,
) {
  return [
    t("Fictional model rollout and sample observations."),
    t(rolloutRule),
    ...rolloutWindows.map(({ id, observation, expected, explanation }, index) => {
      const choice = choices[id];
      return [
        t("Monitoring window {number}", { number: number(index + 1) }),
        t(observation),
        ...(choice
          ? [t("Your decision: {decision}", { decision: t(rolloutActions[choice]) })]
          : []),
        t("Rubric: {decision}", { decision: t(rolloutActions[expected]) }),
        t(explanation),
      ].join("\n");
    }),
  ].join("\n\n");
}
