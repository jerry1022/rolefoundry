import type { PublishedJob } from "./model";

export type PostedPay = NonNullable<PublishedJob["salary"]>;
type Job = Pick<PublishedJob, "salary" | "id">;
export type PayStatus = "meets" | "overlaps" | "below" | "unknown";

export function readPayTarget(raw: string): number | null | undefined {
  const text = raw.normalize("NFKC").trim();
  if (!text) return undefined;
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/u.test(text)) return null;
  const value = Number(text.replaceAll(",", ""));
  return value > 0 && value <= 1_000_000_000_000 ? value : null;
}

export function payStatus({ min, max }: PostedPay, target: number): PayStatus {
  if (min !== null && min >= target) return "meets";
  if (max !== null && max < target) return "below";
  if (min !== null && max !== null) return "overlaps";
  return "unknown";
}

/** Each option is a distinct published unit. Do not annualize or convert. */
export function payGroups(jobs: readonly Job[]) {
  const units = new Map<
    string,
    { key: string; currency: string; interval: PostedPay["interval"]; count: number }
  >();
  for (const { salary } of jobs) {
    if (!salary) continue;
    const { currency, interval } = salary;
    const key = currency + "-" + interval;
    const group = units.get(key) ?? { key, currency, interval, count: 0 };
    group.count++;
    units.set(key, group);
  }
  return [...units.values()].sort((a, b) => b.count - a.count || (a.key < b.key ? -1 : 1));
}

export function comparePostedPay<T extends Job>(
  jobs: readonly T[],
  unit: string,
  target: number | undefined,
) {
  const totals = { meets: 0, overlaps: 0, below: 0, unknown: 0 };
  let ceiling = target ?? 0;
  const rows = jobs.flatMap((job) => {
    const { salary } = job;
    if (!salary || salary.currency + "-" + salary.interval !== unit) return [];
    const status = target === undefined ? undefined : payStatus(salary, target);
    if (status) totals[status]++;
    ceiling = Math.max(ceiling, salary.max ?? salary.min ?? 0);
    return [{ job, salary, status }];
  });
  // Order by stated minimum. An upper limit alone cannot establish a floor.
  rows.sort(
    (a, b) =>
      (b.salary.min ?? 0) - (a.salary.min ?? 0) || (b.salary.max ?? 0) - (a.salary.max ?? 0),
  );
  return { rows, totals, ceiling };
}
