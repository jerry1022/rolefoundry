/** Null means the relevant activity is unknown, never an empty account. */
export type StartingActivity = {
  applications: boolean | null;
  preparation: boolean | null;
  learning: boolean | null;
  workExample: boolean | null;
  interview: boolean | null;
};
export function unknownStartingActivity(): StartingActivity {
  return {
    applications: null,
    preparation: null,
    learning: null,
    workExample: null,
    interview: null,
  };
}
export function hasWorkExample(
  items: readonly { source: string; context: string; url: string | null }[],
) {
  return items.some(
    (item) =>
      (item.source === "portfolio-reference" && !!item.url) ||
      (["self-report", "resume-claim"].includes(item.source) && item.context.trim().length > 0),
  );
}
export type StartingKind = "target" | "work-example" | "interview";
export function startingSuggestions(activity: StartingActivity) {
  const target = [activity.applications, activity.preparation, activity.learning];
  const hasTarget = target.includes(true)
    ? true
    : target.every((value) => value === false)
      ? false
      : null;
  const candidates = [
    {
      kind: "target" as const,
      present: hasTarget,
      href: "/jobs/",
      minutes: 5,
      priority: 45,
      category: "target",
    },
    {
      kind: "work-example" as const,
      present: activity.workExample,
      href: "/profile/",
      minutes: 10,
      priority: 46,
      category: "evidence",
    },
    {
      kind: "interview" as const,
      present: activity.interview,
      href: "/interviews/",
      minutes: 15,
      priority: 47,
      category: "practice",
    },
  ];
  return candidates
    .filter((item) => item.present === false)
    .map(({ present: _present, ...item }) => ({ ...item, key: "start:" + item.kind, order: 0 }));
}
