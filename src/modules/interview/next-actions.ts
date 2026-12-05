import type { InterviewReport, InterviewSession } from "./model";

export type PracticeAction = { session: InterviewSession; due: number } & (
  | { kind: "continue" | "report"; index?: never }
  | { kind: "practice"; index: number; item: InterviewReport["plan"][number] }
);

export function dueInterviewActions(
  sessions: readonly InterviewSession[],
  now: number,
): PracticeAction[] {
  const actions: PracticeAction[] = [];
  for (const session of sessions) {
    const { report } = session;
    if (session.state === "active")
      actions.push({ session, kind: "continue", due: Date.parse(session.created_at) });
    else if (!report && session.attempts < 3)
      actions.push({ session, kind: "report", due: Date.parse(session.created_at) });
    else if (report)
      report.plan.forEach((item, index) => {
        const nextDue = session.practice[String(index)]?.nextDue;
        const due = nextDue
          ? Date.parse(nextDue)
          : Date.parse(report.generatedAt) + (item.week - 1) * 7 * 86400000;
        if (due <= now) actions.push({ session, kind: "practice", index, item, due });
      });
  }
  return actions.sort(
    (a, b) =>
      a.due - b.due ||
      a.session.id.localeCompare(b.session.id) ||
      (a.index ?? -1) - (b.index ?? -1),
  );
}

/** A bounded queue for the interview workspace. */
export function nextPracticeActions(
  sessions: readonly InterviewSession[],
  now: number,
): PracticeAction[] {
  return dueInterviewActions(sessions, now).slice(0, 3);
}
