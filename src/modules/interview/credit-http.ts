import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { identityContext } from "../identity/server";
import { safeDatabaseError } from "../platform/database-errors";
import { ApplicationError } from "../platform/errors";
import { readJsonBody, readJsonBytes } from "../platform/http";
import { PaddleSandbox, paddleSandboxConfig } from "./adapters/paddle-sandbox";
import { paddleSandboxToken, paddleTransactionId } from "./credit-checkout";

const notConfigured = () =>
  new ApplicationError(
    "RF_NOT_CONFIGURED",
    503,
    "This service is not configured for this deployment.",
  );

function sandboxClientToken() {
  return paddleSandboxToken.safeParse(process.env.ROLEFOUNDRY_PADDLE_SANDBOX_CLIENT_TOKEN).data;
}

export function interviewCreditCheckoutEnabled() {
  return Boolean(sandboxClientToken() && paddleSandboxConfig(process.env));
}

async function rpc(client: SupabaseClient, procedure: string, input?: Record<string, unknown>) {
  const result = await client.rpc(procedure, input);
  if (result.error) throw safeDatabaseError(result.error);
  return result.data;
}

const intentSchema = z.object({
  intentId: z.uuid(),
  transactionId: paddleTransactionId.nullable(),
});
const walletSchema = z.object({ sandbox: z.number().int().nonnegative() });

export async function interviewCreditAction(
  request: Request,
  action: "credit-wallet" | "credit-checkout" | "paddle-webhook",
  actorContext?: {
    identity: Awaited<ReturnType<typeof identityContext>>;
    ownerId: string;
    reportEnabled: () => Promise<boolean>;
  },
) {
  if (request.method !== (action === "credit-wallet" ? "GET" : "POST"))
    throw new ApplicationError("RF_NOT_FOUND", 404, "The resource is unavailable.");
  const config = paddleSandboxConfig(process.env);
  if (!config) throw notConfigured();
  const paddle = new PaddleSandbox(config);
  if (action === "paddle-webhook") {
    const bytes = await readJsonBytes(request, 64 * 1024);
    const receipt = await paddle.readNotification(
      bytes,
      request.headers.get("paddle-signature"),
      request.signal,
    );
    if (receipt) {
      const identity = await identityContext();
      await rpc(identity.privileged(), "interview_credit_record_order", receipt);
    }
    return { received: true };
  }
  const clientToken = sandboxClientToken();
  if (!clientToken || !actorContext) throw notConfigured();
  const { identity, ownerId } = actorContext;
  if (action === "credit-wallet") {
    const balance = walletSchema.parse(await rpc(identity.client, "interview_credit_balance"));
    return {
      mode: "sandbox",
      ownerId,
      clientToken,
      available: balance.sandbox,
      offer: { credits: config.credits, currency: config.currency, subtotalMinor: config.subtotal },
    };
  }
  const { expectedOwnerId } = await readJsonBody(
    request,
    z.object({ expectedOwnerId: z.uuid() }).strict(),
  );
  if (expectedOwnerId !== ownerId)
    throw new ApplicationError("RF_FORBIDDEN", 403, "This operation is not permitted.");
  const key = z.uuid().parse(request.headers.get("idempotency-key"));
  if (!(await actorContext.reportEnabled())) throw notConfigured();
  const client = identity.privileged();
  const input = {
    p_user: ownerId,
    p_key: key,
    p_merchant: config.merchant,
    p_price: config.price,
    p_test: true,
    p_credits: config.credits,
    p_currency: config.currency,
    p_subtotal: config.subtotal,
  };
  const prepare = async () =>
    intentSchema.parse(await rpc(client, "interview_credit_checkout_intent", input));
  const intent = await prepare();
  if (intent.transactionId)
    return { mode: "sandbox", ownerId, transactionId: intent.transactionId };
  const transaction = await paddle.create(intent.intentId, request.signal);
  try {
    const bound = await rpc(client, "interview_credit_bind_transaction", {
      p_user: ownerId,
      p_intent: intent.intentId,
      p_transaction: transaction,
    });
    return { mode: "sandbox", ownerId, transactionId: paddleTransactionId.parse(bound) };
  } catch (error) {
    // Concurrent requests may both create a draft. Only the bound transaction is exposed.
    if (!(error instanceof ApplicationError) || error.code !== "RF_CONFLICT") throw error;
    const winner = await prepare();
    if (!winner.transactionId) throw error;
    return { mode: "sandbox", ownerId, transactionId: winner.transactionId };
  }
}
