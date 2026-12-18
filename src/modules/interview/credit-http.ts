import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { identityContext } from "../identity/server";
import { safeDatabaseError } from "../platform/database-errors";
import { ApplicationError } from "../platform/errors";
import { readJsonBody, readJsonBytes } from "../platform/http";
import {
  PaddleCreditProvider,
  paddleLiveConfig,
  paddleSandboxConfig,
} from "./adapters/paddle-credit-provider";
import {
  interviewCreditConfirmation,
  interviewCreditHistorySchema,
  interviewCreditOfferSchema,
  interviewCreditModeSchema,
  paddleLiveToken,
  paddleSandboxToken,
  type InterviewCreditMode,
  paddleTransactionId,
  sameInterviewCreditOffer,
} from "./credit-checkout";

const notConfigured = () =>
  new ApplicationError(
    "RF_NOT_CONFIGURED",
    503,
    "This service is not configured for this deployment.",
  );

function paymentConfig() {
  return paddleSandboxConfig(process.env) ?? paddleLiveConfig(process.env);
}

function checkoutToken(config: ReturnType<typeof paymentConfig>) {
  const env = process.env;
  if (config?.mode === "sandbox") {
    return paddleSandboxToken.safeParse(env.ROLEFOUNDRY_PADDLE_SANDBOX_CLIENT_TOKEN).data;
  }
  if (config?.mode === "live" && env.ROLEFOUNDRY_INTERVIEW_CREDIT_LIVE_ENABLED === "true") {
    return paddleLiveToken.safeParse(env.ROLEFOUNDRY_PADDLE_LIVE_CLIENT_TOKEN).data;
  }
}

export function interviewCreditMode(): InterviewCreditMode | undefined {
  return interviewCreditModeSchema.safeParse(process.env.ROLEFOUNDRY_INTERVIEW_CREDIT_MODE).data;
}

export function interviewCreditCheckoutMode() {
  const config = paymentConfig();
  return checkoutToken(config) ? config?.mode : undefined;
}

function requireExpectedMode(mode: InterviewCreditMode, expectedMode?: InterviewCreditMode) {
  if ((expectedMode ?? "sandbox") !== mode)
    throw new ApplicationError(
      "RF_CONFLICT",
      409,
      "The credit checkout changed. Refresh before trying again.",
    );
}

async function rpc(client: SupabaseClient, procedure: string, input?: Record<string, unknown>) {
  const result = await client.rpc(procedure, input);
  if (result.error) throw safeDatabaseError(result.error);
  return result.data;
}

const intentSchema = z.object({ intentId: z.uuid() });
const providerClaim = z.discriminatedUnion("state", [
  z.object({ state: z.literal("bound"), transactionId: paddleTransactionId }),
  z.object({ state: z.literal("claimed"), claim: z.uuid() }),
]);
const balance = z.number().int().nonnegative();
const walletSchema = z.object({ sandbox: balance, live: balance });

function creditOffer(config: NonNullable<ReturnType<typeof paymentConfig>>) {
  return { credits: config.credits, currency: config.currency, subtotalMinor: config.subtotal };
}

// Keep paid balances visible during a pause. A sandbox offer never represents
// the user's actual cost, so expose only the free allowance outside live mode.
export async function reportFunding(client: SupabaseClient) {
  if (interviewCreditMode() !== "live") return { mode: "free" as const };
  const balance = walletSchema.parse(await rpc(client, "interview_credit_balance"));
  const config = paymentConfig();
  const offer = config?.mode === "live" && checkoutToken(config) ? creditOffer(config) : undefined;
  return { mode: "live" as const, available: balance.live, ...(offer && { offer }) };
}

export async function interviewCreditAction(
  request: Request,
  action:
    "credit-wallet" | "credit-checkout" | "credit-history" | "credit-reconcile" | "paddle-webhook",
  actorContext?: {
    identity: Awaited<ReturnType<typeof identityContext>>;
    ownerId: string;
    reportEnabled?: () => Promise<boolean>;
  },
) {
  const get = action === "credit-wallet" || action === "credit-history";
  if (request.method !== (get ? "GET" : "POST"))
    throw new ApplicationError("RF_NOT_FOUND", 404, "The resource is unavailable.");
  if (action === "credit-history") {
    const mode = interviewCreditMode();
    if (!mode || !actorContext) throw notConfigured();
    const { identity, ownerId } = actorContext;
    return interviewCreditHistorySchema.parse({
      mode,
      ownerId,
      orders:
        mode === "sandbox"
          ? await rpc(identity.client, "interview_credit_sandbox_history")
          : await rpc(identity.client, "interview_credit_history", { p_test: false }),
    });
  }
  const config = paymentConfig();
  if (action === "paddle-webhook") {
    if (!config) throw notConfigured();
    const paddle = new PaddleCreditProvider(config);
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
  const mode = interviewCreditMode();
  if (!mode || !actorContext) throw notConfigured();
  const clientToken = checkoutToken(config);
  const sandbox = mode === "sandbox";
  if (sandbox && !clientToken) throw notConfigured();
  const { identity, ownerId } = actorContext;
  const confirmationFor = async (merchant: string, transactionId: string) =>
    interviewCreditConfirmation.parse(
      await rpc(
        identity.client,
        sandbox ? "interview_credit_sandbox_confirmation" : "interview_credit_confirmation",
        {
          p_merchant: merchant,
          p_transaction: transactionId,
          ...(!sandbox && { p_test: false }),
        },
      ),
    );
  const offer = config && creditOffer(config);
  if (action === "credit-reconcile") {
    if (!config) throw notConfigured();
    const { expectedOwnerId, expectedMode, transactionId } = await readJsonBody(
      request,
      z
        .object({
          expectedOwnerId: z.uuid(),
          expectedMode: interviewCreditModeSchema.optional(),
          transactionId: paddleTransactionId,
        })
        .strict(),
    );
    if (expectedOwnerId !== ownerId)
      throw new ApplicationError("RF_FORBIDDEN", 403, "This operation is not permitted.");
    requireExpectedMode(mode, expectedMode);
    const before = await confirmationFor(config.merchant, transactionId);
    if (before === "unknown")
      throw new ApplicationError("RF_NOT_FOUND", 404, "The resource is unavailable.");
    if (before !== "pending") return { mode, ownerId, confirmation: before };
    const receipt = await new PaddleCreditProvider(config).reconcile(transactionId, request.signal);
    if (receipt) await rpc(identity.privileged(), "interview_credit_record_order", receipt);
    return { mode, ownerId, confirmation: await confirmationFor(config.merchant, transactionId) };
  }
  if (action === "credit-wallet") {
    const query = new URL(request.url).searchParams.getAll("transactionId");
    const [transaction] = z.array(paddleTransactionId).max(1).parse(query);
    const confirmation =
      transaction && config ? await confirmationFor(config.merchant, transaction) : undefined;
    const balance = walletSchema.parse(await rpc(identity.client, "interview_credit_balance"));
    const wallet = {
      mode,
      ownerId,
      available: balance[mode],
      ...(confirmation && { confirmation }),
    };
    return clientToken && offer
      ? { ...wallet, clientToken, offer }
      : { ...wallet, checkoutPaused: true };
  }
  if (!config || !clientToken || !offer) throw notConfigured();
  const { expectedOwnerId, expectedMode, expectedOffer } = await readJsonBody(
    request,
    z
      .object({
        expectedOwnerId: z.uuid(),
        expectedMode: interviewCreditModeSchema.optional(),
        expectedOffer: interviewCreditOfferSchema,
      })
      .strict(),
  );
  if (expectedOwnerId !== ownerId)
    throw new ApplicationError("RF_FORBIDDEN", 403, "This operation is not permitted.");
  requireExpectedMode(mode, expectedMode);
  if (!sameInterviewCreditOffer(expectedOffer, offer))
    throw new ApplicationError(
      "RF_CONFLICT",
      409,
      "The credit offer changed. Review the updated bundle before opening checkout again.",
    );
  const key = z.uuid().parse(request.headers.get("idempotency-key"));
  if (!(await actorContext.reportEnabled?.())) throw notConfigured();
  const client = identity.privileged();
  const input = {
    p_user: ownerId,
    p_key: key,
    p_merchant: config.merchant,
    p_price: config.price,
    p_test: sandbox,
    p_credits: config.credits,
    p_currency: config.currency,
    p_subtotal: config.subtotal,
  };
  const { intentId } = intentSchema.parse(
    await rpc(client, "interview_credit_checkout_intent", input),
  );
  const scope = { p_user: ownerId, p_intent: intentId, ...(!sandbox && { p_test: false }) };
  const checkout = providerClaim.parse(
    await rpc(client, "interview_credit_begin_provider_checkout", scope),
  );
  if (checkout.state === "bound") return { mode, ownerId, transactionId: checkout.transactionId };

  const transaction = await new PaddleCreditProvider(config).create(intentId, request.signal);
  const bound = await rpc(client, "interview_credit_finish_provider_checkout", {
    ...scope,
    p_claim: checkout.claim,
    p_transaction: transaction,
  });
  return { mode, ownerId, transactionId: paddleTransactionId.parse(bound) };
}
