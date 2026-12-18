import { z } from "zod";

export const paddleTransactionId = z.string().regex(/^txn_[a-z0-9]{26}$/);
export const paddleSandboxToken = z.string().regex(/^test_[a-zA-Z0-9]{16,128}$/);

export const paddleLiveToken = z.string().regex(/^live_[a-zA-Z0-9]{16,128}$/);
export const interviewCreditModeSchema = z.enum(["sandbox", "live"]);
export type InterviewCreditMode = z.infer<typeof interviewCreditModeSchema>;

const creditResponse = z.object({ mode: interviewCreditModeSchema, ownerId: z.uuid() });
const amount = z.object({
  currency: z.string().regex(/^[A-Z]{3}$/),
  subtotalMinor: z.number().int().positive(),
});
const bundle = amount.extend({ credits: z.number().int().min(1).max(20) });
const zonedDate = z.iso.datetime({ offset: true });
export const interviewCreditHistorySchema = creditResponse.extend({
  orders: z
    .array(
      bundle.extend({
        orderedAt: zonedDate,
        refundedAt: zonedDate.nullable(),
      }),
    )
    .max(20),
});
export const interviewCreditConfirmation = z.enum(["unknown", "pending", "confirmed", "refunded"]);
export const interviewCreditOfferSchema = bundle
  .extend({ subtotalMinor: amount.shape.subtotalMinor.max(999999999) })
  .strict();
type InterviewCreditOffer = z.infer<typeof interviewCreditOfferSchema>;
export function sameInterviewCreditOffer(a: InterviewCreditOffer, b: InterviewCreditOffer) {
  return (
    a.credits === b.credits && a.currency === b.currency && a.subtotalMinor === b.subtotalMinor
  );
}
const wallet = creditResponse.extend({
  available: z.number().int().nonnegative(),
  confirmation: interviewCreditConfirmation.optional(),
});
const purchaseWallet = wallet.extend({
  checkoutPaused: z.literal(false).optional(),
  offer: interviewCreditOfferSchema,
});
export const interviewWalletSchema = z.union([
  wallet.extend({ mode: z.literal("live"), checkoutPaused: z.literal(true) }).strict(),
  purchaseWallet.extend({ mode: z.literal("sandbox"), clientToken: paddleSandboxToken }),
  purchaseWallet.extend({ mode: z.literal("live"), clientToken: paddleLiveToken }),
]);
export const interviewCheckoutSchema = creditResponse.extend({
  transactionId: paddleTransactionId,
});

export const interviewReceiptCheckSchema = creditResponse.extend({
  confirmation: interviewCreditConfirmation,
});

export function formatCreditSubtotal(locale: string, currency: string, subtotalMinor: number) {
  const formatter = new Intl.NumberFormat(locale, { style: "currency", currency });
  const digits = formatter.resolvedOptions().maximumFractionDigits ?? 2;
  return formatter.format(subtotalMinor / 10 ** digits);
}

/** One report beyond the free allowance uses one credit. Packs are sold whole. */
export function reportCreditEstimate(
  reports: number,
  available: number,
  offer: z.infer<typeof interviewCreditOfferSchema>,
) {
  const deficit = Math.max(0, reports - available);
  const packs = Math.ceil(deficit / offer.credits);
  return {
    packs,
    subtotalMinor: packs * offer.subtotalMinor,
    remaining: available + packs * offer.credits - reports,
  };
}
