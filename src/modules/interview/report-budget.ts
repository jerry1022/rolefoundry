import { z } from "zod";
import { utcWeekStart, usageSchema } from "../identity/core";
import { interviewCreditOfferSchema, reportCreditEstimate } from "./credit-checkout";

const count = z.number().int().nonnegative();
const allowanceSchema = usageSchema
  .extend({
    feature: z.literal("interview"),
    limit: count,
    reserved: count,
    consumed: count,
    periodStart: z.iso.datetime({ offset: true }),
  })
  .strict();
const fundingSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("free") }).strict(),
  z
    .object({
      mode: z.literal("live"),
      available: count,
      offer: interviewCreditOfferSchema.optional(),
    })
    .strict(),
]);

// A planning read never includes a provider token or a payment identifier.
export const reportBudgetSchema = z
  .object({
    ownerId: z.uuid(),
    allowance: allowanceSchema,
    funding: fundingSchema,
  })
  .strict();
export type ReportBudgetSnapshot = z.infer<typeof reportBudgetSchema>;

export function currentReportBudget(value: unknown, ownerId: string, now: number) {
  const parsed = reportBudgetSchema.safeParse(value);
  if (!parsed.success || parsed.data.ownerId !== ownerId) return null;
  const week = utcWeekStart(new Date(now)).getTime();
  if (Date.parse(parsed.data.allowance.periodStart) !== week) return null;
  return { ...parsed.data, resetAt: week + 7 * 24 * 60 * 60 * 1000 };
}

export function planReports({ allowance, funding }: ReportBudgetSnapshot, requested: number) {
  const remaining = Math.max(0, allowance.limit - allowance.consumed - allowance.reserved);
  const free = Math.min(requested, remaining);
  const extra = requested - free;
  const credits = funding.mode === "live" ? funding.available : 0;
  const existing = Math.min(extra, credits);
  return {
    remaining,
    free,
    existing,
    uncovered: extra - existing,
    estimate:
      funding.mode === "live" && funding.offer
        ? reportCreditEstimate(extra, credits, funding.offer)
        : null,
  };
}
