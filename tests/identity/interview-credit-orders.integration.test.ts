import { afterAll, beforeAll, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { LocalFixtures, type LocalMember } from "../support/local-fixtures";

let stack: LocalFixtures;
let owner: LocalMember;
let other: LocalMember;
const product = {
  p_merchant: "rolefoundry-sandbox",
  p_price: "pri_01234567890123456789012345",
  p_test: true,
  p_currency: "USD",
  p_subtotal: 1200,
};

beforeAll(async () => {
  stack = await LocalFixtures.open();
  owner = await stack.member();
  other = await stack.member();
});
afterAll(async () => {
  await stack?.close();
});

function intentArgs(user: LocalMember) {
  return { ...product, p_user: user.id, p_key: crypto.randomUUID(), p_credits: 3 };
}

async function openIntent(user: LocalMember) {
  const result = await stack.privileged.rpc("interview_credit_checkout_intent", intentArgs(user));
  expect(result.error).toBeNull();
  return result.data.intentId as string;
}

function transactionId() {
  return "txn_" + crypto.randomUUID().replaceAll("-", "").slice(0, 26);
}

async function bind(user: LocalMember, intent: string, transaction: string) {
  return stack.privileged.rpc("interview_credit_bind_transaction", {
    p_user: user.id,
    p_intent: intent,
    p_transaction: transaction,
  });
}

function orderArgs(intent: string) {
  return {
    ...product,
    p_intent: intent,
    p_transaction: transactionId(),
    p_ordered_at: new Date().toISOString(),
    p_refunded_at: null as string | null,
  };
}

it("keeps checkout identifiers opaque and issues one intent for concurrent retries", async () => {
  const request = intentArgs(owner);
  const [first, retry] = await Promise.all([
    stack.privileged.rpc("interview_credit_checkout_intent", request),
    stack.privileged.rpc("interview_credit_checkout_intent", request),
  ]);
  expect(first.error).toBeNull();
  expect(retry).toEqual(first);
  expect(first.data.intentId).not.toBe(owner.id);
  expect(first.data.intentId).not.toBe(request.p_key);
  const changed = await stack.privileged.rpc("interview_credit_checkout_intent", {
    ...request,
    p_credits: 9,
  });
  expect(changed.error?.message).toBe("RF_CONFLICT");
  expect((await owner.client.rpc("interview_credit_orders")).data).toEqual([]);
  expect((await owner.client.rpc("interview_credit_checkout_intent", request)).error).toBeTruthy();
});

it("accepts a confirmed receipt once and rejects price, variant, mode and owner substitutions", async () => {
  const intent = await openIntent(owner);
  const order = orderArgs(intent);
  expect((await stack.privileged.rpc("interview_credit_record_order", order)).error?.message).toBe(
    "RF_CONFLICT",
  );
  expect((await bind(other, intent, order.p_transaction)).error?.message).toBe("RF_NOT_FOUND");
  expect((await bind(owner, intent, order.p_transaction)).data).toBe(order.p_transaction);
  expect((await bind(owner, intent, order.p_transaction)).data).toBe(order.p_transaction);
  expect((await bind(owner, intent, transactionId())).error?.message).toBe("RF_CONFLICT");
  for (const change of [
    { p_subtotal: 1199 },
    { p_price: "pri_91234567890123456789012345" },
    { p_test: false },
  ]) {
    const result = await stack.privileged.rpc("interview_credit_record_order", {
      ...order,
      ...change,
    });
    expect(result.error?.message).toBe("RF_CONFLICT");
  }
  const accepted = await Promise.all(
    [1, 2].map(() => stack.privileged.rpc("interview_credit_record_order", order)),
  );
  expect(accepted.map(({ error, data }) => [error, data])).toEqual([
    [null, "paid"],
    [null, "paid"],
  ]);
  const otherIntent = await openIntent(other);
  expect((await bind(other, otherIntent, order.p_transaction)).error?.message).toBe("RF_CONFLICT");
  const duplicate = await stack.privileged.rpc("interview_credit_record_order", {
    ...order,
    p_intent: otherIntent,
    p_ordered_at: new Date().toISOString(),
  });
  expect(duplicate.error?.message).toBe("RF_CONFLICT");
  expect((await other.client.rpc("interview_credit_orders")).data).toEqual([]);
  expect(
    (await other.client.rpc("interview_credit_order_rows", { p_user: owner.id })).error,
  ).toBeTruthy();
  expect((await owner.client.from("interview_credit_orders").select("*")).error).toBeTruthy();
  expect((await owner.client.rpc("interview_credit_record_order", order)).error).toBeTruthy();
  const anonymous = createClient(stack.env.API_URL, stack.env.ANON_KEY);
  expect((await anonymous.rpc("interview_credit_orders")).error).toBeTruthy();
  const purchases = await owner.client.rpc("interview_credit_orders");
  expect(purchases.error).toBeNull();
  expect(purchases.data).toEqual([
    {
      testMode: true,
      currency: "USD",
      credits: 3,
      subtotalMinor: 1200,
      orderedAt: expect.any(String),
      refundedAt: null,
    },
  ]);
  expect(JSON.stringify(purchases.data)).not.toContain(order.p_transaction);
  const exported = await stack.privileged.rpc("account_export_snapshot", { u: owner.id });
  expect(exported.error).toBeNull();
  expect(exported.data.data.interviewCreditOrders).toEqual(purchases.data);
});

it("keeps a full refund final when delivery arrives before the paid event", async () => {
  const buyer = await stack.member();
  const intent = await openIntent(buyer);
  const paid = orderArgs(intent);
  expect((await bind(buyer, intent, paid.p_transaction)).data).toBe(paid.p_transaction);
  const refund = { ...paid, p_refunded_at: new Date().toISOString() };
  expect((await stack.privileged.rpc("interview_credit_record_order", refund)).data).toBe(
    "refunded",
  );
  expect((await stack.privileged.rpc("interview_credit_record_order", paid)).data).toBe("refunded");
  const purchases = await buyer.client.rpc("interview_credit_orders");
  expect(purchases.data).toHaveLength(1);
  expect(
    purchases.data.filter((entry: { refundedAt: string | null }) => entry.refundedAt),
  ).toHaveLength(1);
});

it("expires unused intents while honoring payments on checkouts already opened", async () => {
  const missing = orderArgs(crypto.randomUUID());
  expect((await stack.privileged.rpc("interview_credit_record_order", missing)).data).toBe(
    "ignored",
  );
  const expired = orderArgs(await openIntent(owner));
  const alreadyOpened = orderArgs(await openIntent(owner));
  expect((await bind(owner, alreadyOpened.p_intent, alreadyOpened.p_transaction)).error).toBeNull();
  await stack.sql.query(
    "update public.interview_credit_orders set created_at=now()-interval '2 hour',expires_at=now()-interval '1 hour' where id=any($1::uuid[])",
    [[expired.p_intent, alreadyOpened.p_intent]],
  );
  expect((await bind(owner, expired.p_intent, expired.p_transaction)).error?.message).toBe(
    "RF_CONFLICT",
  );
  expect((await stack.privileged.rpc("interview_credit_record_order", alreadyOpened)).data).toBe(
    "paid",
  );
});
