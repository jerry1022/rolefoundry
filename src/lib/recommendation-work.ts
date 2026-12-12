import { msg } from "./i18n";

// One future play per fictional listener. A zero means the held-out track
// was absent from the first three recommendations.
export const listeningCases = [
  { id: "N1", group: "new", baseline: 1, candidate: 3 },
  { id: "N2", group: "new", baseline: 1, candidate: 0 },
  { id: "N3", group: "new", baseline: 2, candidate: 0 },
  { id: "R1", group: "returning", baseline: 1, candidate: 1 },
  { id: "R2", group: "returning", baseline: 0, candidate: 1 },
  { id: "R3", group: "returning", baseline: 0, candidate: 2 },
  { id: "R4", group: "returning", baseline: 0, candidate: 2 },
  { id: "R5", group: "returning", baseline: 0, candidate: 3 },
] as const;
export const groups = {
  all: msg("All listeners"),
  new: msg("New listeners"),
  returning: msg("Returning listeners"),
};
export const models = {
  baseline: msg("Current model"),
  candidate: msg("Proposed model"),
};
export const choices = {
  ship: msg("Switch everyone to the proposed model"),
  hold: msg("Keep the current model and investigate new listeners"),
  reverse: msg("Keep the current model and investigate returning listeners"),
};
export type Decision = keyof typeof choices;
export type Cutoff = 1 | 3;
export const rule = msg(
  "For this exercise, switch only if the overall hit rate rises and neither group loses hits.",
);
export const caveat = msg(
  "Eight fictional cases cannot predict real listening behavior. Check a larger time-based sample before testing a change with listeners.",
);

export function listeningResults(k: Cutoff, group: keyof typeof groups) {
  const rows = listeningCases.filter((row) => group === "all" || row.group === group);
  const hits = (model: keyof typeof models) =>
    rows.filter((row) => row[model] > 0 && row[model] <= k).length;
  return { baseline: hits("baseline"), candidate: hits("candidate"), total: rows.length };
}

export function recommendationSearch(k: Cutoff, decision: Decision) {
  return new URLSearchParams({ ranking: k + "-" + decision }).toString();
}
export function recommendationAnswer(params: Pick<URLSearchParams, "getAll">) {
  const values = params.getAll("ranking");
  if (values.length !== 1) return;
  const [cutoff, decision, ...extra] = values[0].split("-");
  if (extra.length || !["1", "3"].includes(cutoff) || !Object.hasOwn(choices, decision)) return;
  return { k: Number(cutoff) as Cutoff, decision: decision as Decision };
}

export function rankingExplanation(k: Cutoff) {
  return k === 3
    ? msg(
        "Overall hits rise from 4 to 6. Returning listeners gain four hits, but new listeners lose two. The overall gain hides the regression.",
      )
    : msg(
        "With just the first slot, overall hits fall from 3 to 2. Both missed hits among new listeners matter even though returning listeners gain one.",
      );
}

export function rankingEvidence(
  { k, decision }: { k: Cutoff; decision: Decision },
  t: (message: string, values?: Record<string, number | string>) => string,
) {
  return [
    t("Simulation only · Recommendation review · K = {k}", { k }),
    t(rule),
    ...Object.entries(groups).map(([key, label]) => {
      const { baseline, candidate, total } = listeningResults(k, key as keyof typeof groups);
      return t("{group} · Current {a}/{n} · Proposed {b}/{n}", {
        group: t(label),
        a: baseline,
        b: candidate,
        n: total,
      });
    }),
    t("Your decision: {decision}", { decision: t(choices[decision]) }),
    t("Rubric: {decision}", { decision: t(choices.hold) }),
    t(rankingExplanation(k)),
    t(caveat),
  ].join("\n");
}

export const rankingPython = `"""Offline recommendation exercise. Fictional ranks only. Run with Python 3."""
# Each listener has one held-out future play. Zero means missing from top three.
# ID, group, rank under current model, rank under proposed model
rows = [
${listeningCases.map((r) => '    ("' + r.id + '", "' + r.group + '", ' + r.baseline + ", " + r.candidate + "),").join("\n")}
]


def hits(sample, column, k):
    return sum(0 < row[column] <= k for row in sample)


def review(k):
    better = True
    for group in ("all", "new", "returning"):
        sample = [r for r in rows if group == "all" or r[1] == group]
        old, new = hits(sample, 2, k), hits(sample, 3, k)
        print(f"Hit@{k} {group}: {old}/{len(sample)} -> {new}/{len(sample)}")
        better &= new > old if group == "all" else new >= old
    return "switch" if better else "hold"


for cutoff in (1, 3):
    print(review(cutoff))
# Try a second candidate. What would it take to pass the rule at both cutoffs?
`;
