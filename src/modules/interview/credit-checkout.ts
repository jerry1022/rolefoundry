import { z } from "zod";

export const paddleTransactionId = z.string().regex(/^txn_[a-z0-9]{26}$/);
export const paddleSandboxToken = z.string().regex(/^test_[a-zA-Z0-9]{16,128}$/);

const sandboxResponse = z.object({ mode: z.literal("sandbox"), ownerId: z.uuid() });
export const interviewWalletSchema = sandboxResponse.extend({
  clientToken: paddleSandboxToken,
  available: z.number().int().nonnegative(),
  offer: z.object({
    credits: z.number().int().min(1).max(20),
    currency: z.string().regex(/^[A-Z]{3}$/),
    subtotalMinor: z.number().int().positive().max(999999999),
  }),
});
export const interviewCheckoutSchema = sandboxResponse.extend({
  transactionId: paddleTransactionId,
});
