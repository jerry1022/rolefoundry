import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { ApplicationError } from "../../platform/errors";

import { paddleTransactionId } from "../credit-checkout";

const priceId = z.string().regex(/^pri_[a-z0-9]{26}$/);
const currency = z.string().regex(/^[A-Z]{3}$/);
const minor = z
  .string()
  .regex(/^\d{1,9}$/)
  .transform(Number);
const dateTime = z.iso.datetime({ offset: true });
const offerConfigSchema = z.object({
  price: priceId,
  credits: z.coerce.number().int().min(1).max(20),
  currency,
  subtotal: z.coerce.number().int().positive().max(999999999),
});
const configSchema = offerConfigSchema.extend({
  apiKey: z.string().min(16).max(300),
  webhookSecret: z.string().min(16).max(300),
  merchant: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/),
});
type PaymentMode = "sandbox" | "live";
type Config = z.infer<typeof configSchema> & { mode: PaymentMode };
type Environment = Readonly<Record<string, string | undefined>>;
const paddleLiveKey = /^pdl_live_apikey_[A-Za-z0-9_-]{16,280}$/;
const origins: Record<PaymentMode, string> = {
  sandbox: "https://sandbox-api.paddle.com",
  live: "https://api.paddle.com",
};

function offerSettings(env: Environment, prefix: string) {
  return {
    price: env[prefix + "PRICE"],
    credits: env[prefix + "CREDITS"],
    currency: env[prefix + "CURRENCY"],
    subtotal: env[prefix + "SUBTOTAL"],
  };
}

export function paddleLiveOfferConfig(env: Environment) {
  return offerConfigSchema.safeParse(offerSettings(env, "ROLEFOUNDRY_PADDLE_LIVE_")).data;
}

function creditConfig(env: Environment, mode: PaymentMode): Config | null {
  if (env.ROLEFOUNDRY_INTERVIEW_CREDIT_MODE !== mode) return null;
  const prefix = mode === "sandbox" ? "ROLEFOUNDRY_PADDLE_SANDBOX_" : "ROLEFOUNDRY_PADDLE_LIVE_";
  const config = configSchema.safeParse({
    apiKey: env[prefix + "API_KEY"],
    webhookSecret: env[prefix + "WEBHOOK_SECRET"],
    merchant: env[prefix + "MERCHANT"],
    ...offerSettings(env, prefix),
  }).data;
  if (!config) return null;
  if (mode === "live" ? !paddleLiveKey.test(config.apiKey) : config.apiKey.startsWith("pdl_live_"))
    return null;
  return { ...config, mode };
}

export function paddleSandboxConfig(env: Environment) {
  return creditConfig(env, "sandbox");
}

export function paddleLiveConfig(env: Environment) {
  return creditConfig(env, "live");
}

export function verifyPaddleSignature(
  body: Uint8Array,
  header: string | null,
  secret: string,
  now = Date.now(),
) {
  if (!header || header.length > 512) return false;
  const parts = header.split(";").map((part) => part.trim());
  const timestamps = parts.filter((part) => /^ts=\d{10,12}$/.test(part));
  if (timestamps.length !== 1) return false;
  const stamp = timestamps[0].slice(3);
  if (Math.abs(now - Number(stamp) * 1000) > 5000) return false;
  const expected = createHmac("sha256", secret).update(`${stamp}:`).update(body).digest();
  return parts.some(
    (part) =>
      /^h1=[0-9a-f]{64}$/i.test(part) &&
      timingSafeEqual(expected, Buffer.from(part.slice(3), "hex")),
  );
}

const transaction = z.object({
  id: paddleTransactionId,
  custom_data: z.object({ rolefoundry_intent: z.uuid().optional() }).nullish(),
});
const creditTransaction = transaction.extend({
  collection_mode: z.literal("automatic"),
  currency_code: currency,
  items: z.tuple([
    z.object({
      quantity: z.literal(1),
      price: z.object({
        id: priceId,
        billing_cycle: z.null(),
        unit_price: z.object({ amount: minor, currency_code: currency }),
      }),
    }),
  ]),
});
const checkoutOrder = creditTransaction.extend({
  status: z.enum(["draft", "ready"]),
  discount_id: z.null(),
  details: z.object({
    totals: z.object({ subtotal: minor, discount: z.literal("0"), currency_code: currency }),
  }),
});
const completedOrder = creditTransaction.extend({
  status: z.literal("completed"),
  billed_at: dateTime,
  details: z.object({
    totals: z.object({ discount: z.literal("0"), total: minor.refine((amount) => amount > 0) }),
  }),
});
const notification = z.object({
  event_type: z.string().max(64),
  occurred_at: dateTime,
  data: z.unknown(),
});
const adjustment = z.object({
  transaction_id: paddleTransactionId,
  action: z.string(),
  status: z.string(),
  type: z.string().nullable(),
});

const transactionSnapshot = transaction.extend({
  status: z.enum(["draft", "ready", "billed", "paid", "completed", "canceled", "past_due"]),
  adjustments: z.array(adjustment.extend({ updated_at: dateTime })).optional(),
});

function approvedFullRefund(change: z.infer<typeof adjustment>) {
  return (
    change.status === "approved" &&
    change.type === "full" &&
    (change.action === "refund" || change.action === "chargeback")
  );
}

function unavailable() {
  return new ApplicationError("RF_UNAVAILABLE", 503, "The service is temporarily unavailable.");
}
function invalid() {
  return new ApplicationError("RF_INVALID_INPUT", 400, "The request is invalid.");
}

export class PaddleCreditProvider {
  constructor(
    private readonly config: Config,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  private async request(path: string, signal: AbortSignal, body?: object) {
    try {
      const result = await this.fetcher(origins[this.config.mode] + path, {
        method: body ? "POST" : "GET",
        headers: {
          Authorization: `Bearer ${this.config.apiKey}`,
          Accept: "application/json",
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.any([signal, AbortSignal.timeout(3000)]),
        redirect: "error",
        cache: "no-store",
      });
      if (!result.ok) throw unavailable();
      return z.object({ data: z.unknown() }).parse(await result.json()).data;
    } catch {
      throw unavailable();
    }
  }

  async create(intent: string, signal: AbortSignal) {
    const result = checkoutOrder.safeParse(
      await this.request("/transactions", signal, {
        collection_mode: "automatic",
        items: [{ price_id: this.config.price, quantity: 1 }],
        currency_code: this.config.currency,
        custom_data: { rolefoundry_intent: intent },
      }),
    );
    if (!result.success || result.data.custom_data?.rolefoundry_intent !== intent)
      throw unavailable();
    const { id, items, currency_code, details } = result.data;
    const [{ price }] = items;
    const { totals } = details;
    if (
      price.id !== this.config.price ||
      price.unit_price.amount !== this.config.subtotal ||
      price.unit_price.currency_code !== this.config.currency ||
      currency_code !== this.config.currency ||
      totals.currency_code !== this.config.currency ||
      totals.subtotal !== this.config.subtotal
    )
      throw unavailable();
    return id;
  }

  async reconcile(transactionId: string, signal: AbortSignal) {
    const id = paddleTransactionId.parse(transactionId);
    const data = await this.request(`/transactions/${id}?include=adjustments`, signal);
    const snapshot = transactionSnapshot.safeParse(data);
    if (!snapshot.success || snapshot.data.id !== id) throw unavailable();
    if (snapshot.data.status !== "completed") return null;
    const adjustments = snapshot.data.adjustments ?? [];
    if (adjustments.some((change) => change.transaction_id !== id)) throw unavailable();
    const refund = adjustments
      .filter(approvedFullRefund)
      .sort((left, right) => Date.parse(left.updated_at) - Date.parse(right.updated_at))[0];
    const receipt = this.completedReceipt(data, refund?.updated_at ?? null);
    if (!receipt) throw unavailable();
    return receipt;
  }

  async readNotification(body: Uint8Array, header: string | null, signal: AbortSignal) {
    if (!verifyPaddleSignature(body, header, this.config.webhookSecret))
      throw new ApplicationError("RF_FORBIDDEN", 403, "This operation is not permitted.");
    let event: z.infer<typeof notification>;
    try {
      event = notification.parse(
        JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body)),
      );
    } catch {
      throw invalid();
    }
    let data = event.data;
    let refundedAt: string | null = null;
    if (event.event_type === "adjustment.created" || event.event_type === "adjustment.updated") {
      const change = adjustment.safeParse(data);
      if (!change.success) throw invalid();
      if (!approvedFullRefund(change.data)) return null;
      data = await this.request(`/transactions/${change.data.transaction_id}`, signal);
      if (transaction.safeParse(data).data?.id !== change.data.transaction_id) throw unavailable();
      refundedAt = event.occurred_at;
    } else if (event.event_type !== "transaction.completed") return null;

    return this.completedReceipt(data, refundedAt);
  }

  private completedReceipt(data: unknown, refundedAt: string | null) {
    const source = transaction.safeParse(data);
    if (!source.success) throw invalid();
    const intent = source.data.custom_data?.rolefoundry_intent;
    if (!intent) return null;
    const purchase = completedOrder.safeParse(data);
    if (!purchase.success) throw invalid();
    const order = purchase.data;
    const price = order.items[0].price;
    if (price.unit_price.currency_code !== order.currency_code) throw invalid();
    return {
      p_intent: intent,
      p_merchant: this.config.merchant,
      p_price: price.id,
      p_test: this.config.mode === "sandbox",
      p_transaction: order.id,
      p_currency: order.currency_code,
      p_subtotal: price.unit_price.amount,
      p_ordered_at: order.billed_at,
      p_refunded_at: refundedAt,
    };
  }
}
