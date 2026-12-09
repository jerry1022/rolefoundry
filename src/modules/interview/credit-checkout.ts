import { z } from "zod";

export const paddleTransactionId = z.string().regex(/^txn_[a-z0-9]{26}$/);
export const paddleSandboxToken = z.string().regex(/^test_[a-zA-Z0-9]{16,128}$/);

const sandboxResponse = z.object({ mode: z.literal("sandbox"), ownerId: z.uuid() });
const amount = z.object({
  currency: z.string().regex(/^[A-Z]{3}$/),
  subtotalMinor: z.number().int().positive(),
});
const bundle = amount.extend({ credits: z.number().int().min(1).max(20) });
const zonedDate = z.iso.datetime({ offset: true });
export const interviewCreditHistorySchema = sandboxResponse.extend({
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
export const interviewWalletSchema = sandboxResponse.extend({
  clientToken: paddleSandboxToken,
  available: z.number().int().nonnegative(),
  confirmation: interviewCreditConfirmation.optional(),
  offer: interviewCreditOfferSchema,
});
export const interviewCheckoutSchema = sandboxResponse.extend({
  transactionId: paddleTransactionId,
});

export const interviewReceiptCheckSchema = sandboxResponse.extend({
  confirmation: interviewCreditConfirmation,
});

export function formatCreditSubtotal(locale: string, currency: string, subtotalMinor: number) {
  const formatter = new Intl.NumberFormat(locale, { style: "currency", currency });
  const digits = formatter.resolvedOptions().maximumFractionDigits ?? 2;
  return formatter.format(subtotalMinor / 10 ** digits);
}
