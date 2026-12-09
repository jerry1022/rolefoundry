import { createHmac } from "node:crypto";
import { expect, it, vi } from "vitest";
import env from "../support/paddle-sandbox-fixture.json";
import {
  PaddleSandbox,
  paddleSandboxConfig,
} from "../../src/modules/interview/adapters/paddle-sandbox";

vi.mock("server-only", () => ({}));
const config = paddleSandboxConfig(env)!;
const intent = "00000000-0000-4000-8000-000000000001";
const transaction = "txn_01234567890123456789012345";
const completed = {
  id: transaction,
  status: "completed",
  collection_mode: "automatic",
  currency_code: "USD",
  billed_at: "2026-12-08T08:40:00Z",
  custom_data: { rolefoundry_intent: intent },
  items: [
    {
      quantity: 1,
      price: {
        id: config.price,
        billing_cycle: null,
        unit_price: { amount: "1200", currency_code: "USD" },
      },
    },
  ],
  details: { totals: { discount: "0", total: "1296" } },
};
const draft = {
  ...completed,
  status: "draft",
  discount_id: null,
  details: { totals: { subtotal: "1200", discount: "0", currency_code: "USD", total: "1296" } },
};
const signal = new AbortController().signal;

function signedNotification(event_type: string, data: unknown) {
  const body = new TextEncoder().encode(
    JSON.stringify({
      event_type,
      occurred_at: "2026-12-08T08:41:00Z",
      data,
    }),
  );
  const ts = Math.floor(Date.now() / 1000);
  const h1 = createHmac("sha256", config.webhookSecret).update(`${ts}:`).update(body).digest("hex");
  return { body, header: `ts=${ts};h1=${h1}` };
}

it("creates exactly one configured item on the sandbox API and only sends an opaque intent", async () => {
  const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ data: draft }));
  const service = new PaddleSandbox(config, mockFetch);
  expect(await service.create(intent, signal)).toBe(transaction);
  expect(mockFetch).toHaveBeenCalledOnce();
  const [destination, init] = mockFetch.mock.calls[0];
  expect(destination).toBe("https://sandbox-api.paddle.com/transactions");
  expect(init).toMatchObject({ method: "POST", redirect: "error" });
  expect(JSON.parse(String(init?.body))).toEqual({
    collection_mode: "automatic",
    items: [{ price_id: config.price, quantity: 1 }],
    currency_code: "USD",
    custom_data: { rolefoundry_intent: intent },
  });
  expect(paddleSandboxConfig({ ...env, ROLEFOUNDRY_INTERVIEW_CREDIT_MODE: "live" })).toBeNull();
});

it.each([
  ["already paid", { status: "paid" }],
  ["different currency", { currency_code: "EUR" }],
  ["discounted", { discount_id: "dsc_01234567890123456789012345" }],
  ["discounted totals", { details: { totals: { ...draft.details.totals, discount: "100" } } }],
  ["unexpected subtotal", { details: { totals: { ...draft.details.totals, subtotal: "9900" } } }],
  ["more than one item", { items: [...draft.items, ...draft.items] }],
  ["quantity changed", { items: [{ ...draft.items[0], quantity: 2 }] }],
  [
    "different price",
    {
      items: [
        {
          ...draft.items[0],
          price: { ...draft.items[0].price, id: "pri_91234567890123456789012345" },
        },
      ],
    },
  ],
  [
    "recurring price",
    {
      items: [
        {
          ...draft.items[0],
          price: { ...draft.items[0].price, billing_cycle: { interval: "month", frequency: 1 } },
        },
      ],
    },
  ],
  [
    "different intent",
    { custom_data: { rolefoundry_intent: "00000000-0000-4000-8000-000000000002" } },
  ],
])(
  "rejects a %s checkout before passing its transaction ID to the client",
  async (_label, patch) => {
    const mockFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ data: { ...draft, ...patch } }));
    await expect(new PaddleSandbox(config, mockFetch).create(intent, signal)).rejects.toMatchObject(
      {
        code: "RF_UNAVAILABLE",
      },
    );
  },
);

it("uses the original transaction to normalize an approved full refund", async () => {
  const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ data: completed }));
  const service = new PaddleSandbox(config, mockFetch);
  const refund = {
    transaction_id: transaction,
    action: "refund",
    type: "full",
    status: "approved",
  };
  const event = signedNotification("adjustment.updated", refund);
  expect(await service.readNotification(event.body, event.header, signal)).toEqual({
    p_intent: intent,
    p_merchant: config.merchant,
    p_price: config.price,
    p_test: true,
    p_transaction: transaction,
    p_currency: "USD",
    p_subtotal: 1200,
    p_ordered_at: "2026-12-08T08:40:00Z",
    p_refunded_at: "2026-12-08T08:41:00Z",
  });
  expect(mockFetch.mock.calls[0][0]).toBe(
    `https://sandbox-api.paddle.com/transactions/${transaction}`,
  );
  const pending = signedNotification("adjustment.created", {
    ...refund,
    status: "pending_approval",
  });
  expect(await service.readNotification(pending.body, pending.header, signal)).toBeNull();
  const partial = signedNotification("adjustment.created", { ...refund, type: "partial" });
  expect(await service.readNotification(partial.body, partial.header, signal)).toBeNull();
  expect(mockFetch).toHaveBeenCalledOnce();
});

it("ignores other products and rejects a discounted or recurring credit order", async () => {
  const service = new PaddleSandbox(config);
  const unrelated = signedNotification("transaction.completed", {
    ...completed,
    custom_data: { another_product_id: "example" },
  });
  expect(await service.readNotification(unrelated.body, unrelated.header, signal)).toBeNull();
  const discounted = signedNotification("transaction.completed", {
    ...completed,
    details: { totals: { discount: "100", total: "1100" } },
  });
  await expect(
    service.readNotification(discounted.body, discounted.header, signal),
  ).rejects.toMatchObject({ code: "RF_INVALID_INPUT" });
  const recurring = signedNotification("transaction.completed", {
    ...completed,
    items: [
      {
        ...completed.items[0],
        price: {
          ...completed.items[0].price,
          billing_cycle: { interval: "month", frequency: 1 },
        },
      },
    ],
  });
  await expect(
    service.readNotification(recurring.body, recurring.header, signal),
  ).rejects.toMatchObject({ code: "RF_INVALID_INPUT" });
});

it("reads a completed receipt with a prior full refund without creating a new transaction", async () => {
  const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
    Response.json({
      data: {
        ...completed,
        adjustments: [
          {
            transaction_id: transaction,
            action: "refund",
            type: "full",
            status: "approved",
            updated_at: "2026-12-08T08:42:00Z",
          },
        ],
      },
    }),
  );
  const service = new PaddleSandbox(config, mockFetch);
  await expect(service.reconcile(transaction, signal)).resolves.toMatchObject({
    p_intent: intent,
    p_transaction: transaction,
    p_refunded_at: "2026-12-08T08:42:00Z",
  });
  expect(mockFetch).toHaveBeenCalledExactlyOnceWith(
    `https://sandbox-api.paddle.com/transactions/${transaction}?include=adjustments`,
    expect.objectContaining({ method: "GET" }),
  );
});

it("rejects a mismatched receipt and cannot settle a payment still awaiting processing", async () => {
  const mockFetch = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ data: { ...completed, status: "paid" } }))
    .mockResolvedValueOnce(
      Response.json({ data: { ...completed, id: "txn_11234567890123456789012345" } }),
    );
  const service = new PaddleSandbox(config, mockFetch);
  await expect(service.reconcile(transaction, signal)).resolves.toBeNull();
  await expect(service.reconcile(transaction, signal)).rejects.toMatchObject({
    code: "RF_UNAVAILABLE",
  });
});
