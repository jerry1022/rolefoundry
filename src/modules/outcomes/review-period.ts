import type { OutcomeRow } from "./analytics";

export type OutcomePeriod = { from: string; to: string };
const day = 86400000;
function utcDay(value: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return NaN;
  const time = Date.parse(`${value}T00:00:00.000Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value ? time : NaN;
}
export function validOutcomePeriod(value: OutcomePeriod): boolean {
  const from = utcDay(value.from),
    to = utcDay(value.to);
  return Number.isFinite(from) && Number.isFinite(to) && from <= to;
}
/** Calendar days in UTC, including today. Selecting a preset fixes its bounds until changed. */
export function recentOutcomePeriod(days: 14 | 30 | 90, now: Date): OutcomePeriod {
  const to = now.toISOString().slice(0, 10);
  return { from: new Date(utcDay(to) - (days - 1) * day).toISOString().slice(0, 10), to };
}
/** Keep unapplied rows for the existing exclusion count. A range never implies rejection. */
export function outcomesInPeriod(rows: readonly OutcomeRow[], period: OutcomePeriod | null) {
  if (period && !validOutcomePeriod(period)) throw Error("Invalid outcome review period");
  const from = period ? utcDay(period.from) : -Infinity;
  const until = period ? utcDay(period.to) + day : Infinity;
  let outsidePeriod = 0,
    invalidDates = 0;
  const data = rows.filter((row) => {
    if (row.appliedAt === null) return true;
    const time = Date.parse(row.appliedAt);
    if (!Number.isFinite(time)) {
      invalidDates++;
      return false;
    }
    if (time < from || time >= until) {
      outsidePeriod++;
      return false;
    }
    return true;
  });
  return { data, outsidePeriod, invalidDates };
}
