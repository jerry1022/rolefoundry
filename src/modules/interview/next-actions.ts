import type { InterviewSession } from "./model";
export type PracticeAction = {
  session: InterviewSession;
  kind: "continue" | "report" | "practice";
  index?: number;
  due: number;
};
/** A bounded, deterministic queue derived only from private sessions, never invented activity. */
export function nextPracticeActions(
  sessions: readonly InterviewSession[],
  now: number,
): PracticeAction[] {
  const actions: PracticeAction[] = [];
  for (const session of sessions) {
    if (session.state === "active")
      actions.push({ session, kind: "continue", due: Date.parse(session.created_at) });
    else if (!session.report && session.attempts < 3)
      actions.push({ session, kind: "report", due: Date.parse(session.created_at) });
    else if (session.report)
      session.report.plan.forEach((_, index) => {
        const progress = session.practice[String(index)];
        const due = progress?.nextDue
          ? Date.parse(progress.nextDue)
          : Date.parse(session.report!.generatedAt) +
            (session.report!.plan[index].week - 1) * 7 * 86400000;
        if (due <= now) actions.push({ session, kind: "practice", index, due });
      });
  }
  return actions
    .sort(
      (a, b) =>
        a.due - b.due ||
        a.session.id.localeCompare(b.session.id) ||
        (a.index ?? -1) - (b.index ?? -1),
    )
    .slice(0, 3);
}
