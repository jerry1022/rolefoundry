import { localInputToUtc } from "../applications/record-state";
import { challengeRounds, type InterviewChallenge } from "./interview-challenges";

// Advance calendar dates, not 24-hour intervals. Let the host zone resolve each
// wall time independently, and reject a session that would disappear in a DST gap.
export function challengeSchedule(first: InterviewChallenge, start: string, series: boolean) {
  if (!localInputToUtc(start) || start.length !== 16) return null;
  const rounds = challengeRounds(first);
  if (!rounds.length) return null;
  const rows = [];
  const day = new Date(start.slice(0, 10) + "T00:00:00Z");
  for (let offset = 0; offset < (series ? rounds.length : 1); offset++) {
    const date = day.toISOString().slice(0, 10);
    if (day.getUTCFullYear() > 2100) return null;
    const dueAt = localInputToUtc(date + start.slice(10));
    if (!dueAt) return null;
    rows.push({ item: rounds[offset], dueAt });
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return rows;
}
