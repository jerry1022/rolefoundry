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

function checkoutConfig() {
  const env = process.env;
  const sandbox = paddleSandboxConfig(env);
  if (sandbox) {
    const clientToken = paddleSandboxToken.safeParse(
      env.ROLEFOUNDRY_PADDLE_SANDBOX_CLIENT_TOKEN,
    ).data;
    return clientToken ? { config: sandbox, clientToken } : undefined;
  }
  if (env.ROLEFOUNDRY_INTERVIEW_CREDIT_LIVE_ENABLED !== "true") return;
  const live = paddleLiveConfig(env);
  const clientToken = paddleLiveToken.safeParse(env.ROLEFOUNDRY_PADDLE_LIVE_CLIENT_TOKEN).data;
  return live && clientToken ? { config: live, clientToken } : undefined;
}

export function interviewCreditHistoryMode(): InterviewCreditMode | undefined {
  if (process.env.ROLEFOUNDRY_INTERVIEW_CREDIT_MODE === "sandbox") return "sandbox";
  return paddleLiveConfig(process.env)?.mode;
}

export function interviewCreditCheckoutMode() {
  return checkoutConfig()?.config.mode;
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
    const mode = interviewCreditHistoryMode();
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
  if (action === "paddle-webhook") {
    const config = paddleSandboxConfig(process.env) ?? paddleLiveConfig(process.env);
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
  const settings = checkoutConfig();
  if (!settings || !actorContext) throw notConfigured();
  const { config, clientToken } = settings;
  const { mode } = config;
  const sandbox = mode === "sandbox";
  const paddle = new PaddleCreditProvider(config);
  const { identity, ownerId } = actorContext;
  const offer = {
    credits: config.credits,
    currency: config.currency,
    subtotalMinor: config.subtotal,
  };
  const confirmationFor = async (transactionId: string) =>
    interviewCreditConfirmation.parse(
      await rpc(
        identity.client,
        sandbox ? "interview_credit_sandbox_confirmation" : "interview_credit_confirmation",
        {
          p_merchant: config.merchant,
          p_transaction: transactionId,
          ...(!sandbox && { p_test: false }),
        },
      ),
    );
  if (action === "credit-reconcile") {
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
    const before = await confirmationFor(transactionId);
    if (before === "unknown")
      throw new ApplicationError("RF_NOT_FOUND", 404, "The resource is unavailable.");
    if (before !== "pending") return { mode, ownerId, confirmation: before };
    const receipt = await paddle.reconcile(transactionId, request.signal);
    if (receipt) await rpc(identity.privileged(), "interview_credit_record_order", receipt);
    return { mode, ownerId, confirmation: await confirmationFor(transactionId) };
  }
  if (action === "credit-wallet") {
    const query = new URL(request.url).searchParams.getAll("transactionId");
    const [transaction] = z.array(paddleTransactionId).max(1).parse(query);
    const confirmation = transaction ? await confirmationFor(transaction) : undefined;
    const balance = walletSchema.parse(await rpc(identity.client, "interview_credit_balance"));
    return {
      mode,
      ownerId,
      clientToken,
      available: balance[mode],
      ...(confirmation && { confirmation }),
      offer,
    };
  }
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

  const transaction = await paddle.create(intentId, request.signal);
  const bound = await rpc(client, "interview_credit_finish_provider_checkout", {
    ...scope,
    p_claim: checkout.claim,
    p_transaction: transaction,
  });
  return { mode, ownerId, transactionId: paddleTransactionId.parse(bound) };
}
