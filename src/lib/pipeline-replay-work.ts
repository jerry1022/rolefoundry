import {
  applyReplayBatch,
  existingOrders,
  type ReplayStrategy,
} from "@/modules/learning/pipeline-replay";
import { msg } from "./i18n";

export const replayStrategies = [
  {
    id: "append",
    label: msg("Append every event"),
    outcome: msg("The replay grows the table and inflates the unit total."),
  },
  {
    id: "overwrite",
    label: msg("Overwrite by order ID"),
    outcome: msg("The row count stays stable, but late older events replace newer versions."),
  },
  {
    id: "versioned",
    label: msg("Upsert only a newer version"),
    outcome: msg(
      "The replay keeps the same rows and units, and older events cannot replace newer versions.",
    ),
  },
] as const;

export function replayWarmupChoice(params: Pick<URLSearchParams, "getAll">) {
  const choices = params.getAll("replay");
  return choices.length === 1
    ? replayStrategies.find(({ id }) => id === choices[0])?.id
    : undefined;
}

export function replayWarmupSearch(strategy: ReplayStrategy) {
  return new URLSearchParams({ replay: strategy }).toString();
}

export function replayResults(strategy: ReplayStrategy) {
  const first = applyReplayBatch(existingOrders, strategy);
  const retried = applyReplayBatch(first, strategy);
  return { first, retried };
}

export function replayTotals(
  { first, retried }: ReturnType<typeof replayResults>,
  t: (message: string, values?: Record<string, string | number>) => string,
  number: (value: number) => string,
) {
  const units = (orders: typeof first) =>
    number(orders.reduce((total, order) => total + order.units, 0));
  return [
    t("First delivery: {rows} rows, {units} units.", {
      rows: number(first.length),
      units: units(first),
    }),
    t("After retry: {rows} rows, {units} units.", {
      rows: number(retried.length),
      units: units(retried),
    }),
  ];
}

export function replayEvidence(
  strategy: ReplayStrategy,
  t: (message: string, values?: Record<string, string | number>) => string,
  number: (value: number) => string,
) {
  const { label, outcome } = replayStrategies.find(({ id }) => id === strategy)!;
  return [
    t("Fictional order replay"),
    t("Your decision: {decision}", { decision: t(label) }),
    ...replayTotals(replayResults(strategy), t, number),
    t(outcome),
  ].join("\n");
}
