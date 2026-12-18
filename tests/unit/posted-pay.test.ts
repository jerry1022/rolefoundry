import { expect, it } from "vitest";
import {
  comparePostedPay,
  payGroups,
  payStatus,
  readPayTarget,
  type PostedPay,
} from "../../src/modules/jobs/posted-pay";

const salary = (
  min: number | null,
  max: number | null,
  currency = "USD",
  interval: PostedPay["interval"] = "year",
): PostedPay => ({ currency, interval, min, max });
it("distinguishes a posted minimum from an overlap and keeps insufficient evidence visible", () => {
  expect(payStatus(salary(100, 150), 100)).toBe("meets");
  expect(payStatus(salary(100, 150), 150)).toBe("overlaps");
  expect(payStatus(salary(100, 150), 150.01)).toBe("below");
  expect(payStatus(salary(null, 100), 100)).toBe("unknown");
  expect(payStatus(salary(null, 100), 110)).toBe("below");
  expect(payStatus(salary(100, null), 100)).toBe("meets");
  expect(payStatus(salary(100, null), 110)).toBe("unknown");
});
it("does not mix hourly and yearly rates, assume an annual amount or convert currencies", () => {
  const jobs = [
    salary(null, 300),
    salary(200, 250),
    salary(120, 200),
    salary(100, 110),
    salary(1000, null, "CAD"),
    salary(200, null, "USD", "hour"),
    null,
  ].map((salary, i) => ({ id: String(i), salary }));
  expect(payGroups(jobs).map((g) => [g.key, g.count])).toEqual([
    ["USD-year", 4],
    ["CAD-year", 1],
    ["USD-hour", 1],
  ]);
  const { rows, ceiling, totals } = comparePostedPay(jobs, "USD-year", 200);
  expect(rows.map((r) => r.job.id)).toEqual(["1", "2", "3", "0"]);
  expect(totals).toEqual({ meets: 1, overlaps: 1, below: 1, unknown: 1 });
  expect(ceiling).toBe(300);
  expect(comparePostedPay(jobs, "USD-year", 500).ceiling).toBe(500);
  expect(comparePostedPay(jobs, "USD-hour", undefined).rows[0].status).toBeUndefined();
  expect(comparePostedPay(jobs, "EUR-year", 200).rows).toEqual([]);
});
it("accepts localized digits, rejects ambiguous amounts and distinguishes a blank target", () => {
  expect(readPayTarget("  ")).toBeUndefined();
  expect(readPayTarget("１２３，４５６．７８")).toBe(123456.78);
  expect(readPayTarget("0.01")).toBe(0.01);
  for (const input of [
    "-1",
    "0",
    "100,00",
    "1,234,56",
    "1 000",
    "1.001",
    "1e10",
    "USD200",
    "Infinity",
    "1000000000001",
  ])
    expect(readPayTarget(input)).toBeNull();
});
