import { it, expect } from "vitest";
import {
  currentReportBudget,
  planReports,
  type ReportBudgetSnapshot,
} from "../../src/modules/interview/report-budget";
const now = Date.parse("2026-12-13T23:59:59Z");
const ownerId = "10000000-0000-4000-8000-000000000001";
const budget = {
  ownerId,
  allowance: {
    feature: "interview",
    periodStart: "2026-12-07T00:00:00+00:00",
    limit: 8,
    consumed: 3,
    reserved: 2,
  },
  funding: {
    mode: "live",
    available: 2,
    offer: { credits: 4, currency: "USD", subtotalMinor: 1600 },
  },
} as const satisfies ReportBudgetSnapshot;

it("uses the current owner's allowance only until the UTC week boundary", () => {
  expect(currentReportBudget(budget, ownerId, now)?.resetAt).toBe(now + 1000);
  expect(currentReportBudget(budget, ownerId, now + 1000)).toBeNull();
  expect(currentReportBudget(budget, crypto.randomUUID(), now)).toBeNull();
  for (const funding of [
    { ...budget.funding, mode: "sandbox" },
    { ...budget.funding, clientToken: "unexpected" },
    { mode: "free", available: 5 },
  ]) {
    expect(currentReportBudget({ ...budget, funding }, ownerId, now)).toBeNull();
  }
  for (const allowance of [
    { ...budget.allowance, feature: "resume" },
    { ...budget.allowance, reserved: -2 },
    { ...budget.allowance, periodStart: "bad" },
  ]) {
    expect(currentReportBudget({ ...budget, allowance }, ownerId, now)).toBeNull();
  }
});

it("allocates unreserved free allowance before buying any packs and never double-counts the balance", () => {
  expect(planReports(budget, 2)).toMatchObject({
    remaining: 3,
    free: 2,
    existing: 0,
    uncovered: 0,
    estimate: { packs: 0, remaining: 2 },
  });
  expect(planReports(budget, 5)).toMatchObject({
    free: 3,
    existing: 2,
    uncovered: 0,
    estimate: { packs: 0 },
  });
  expect(planReports(budget, 10)).toEqual({
    remaining: 3,
    free: 3,
    existing: 2,
    uncovered: 5,
    estimate: { packs: 2, subtotalMinor: 3200, remaining: 3 },
  });
  expect(planReports({ ...budget, funding: { mode: "live", available: 2 } }, 7)).toMatchObject({
    free: 3,
    existing: 2,
    uncovered: 2,
    estimate: null,
  });
  expect(planReports({ ...budget, funding: { mode: "free" } }, 7)).toMatchObject({
    free: 3,
    existing: 0,
    uncovered: 4,
    estimate: null,
  });
});
