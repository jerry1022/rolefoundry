import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { LocalFixtures, type LocalMember } from "../support/local-fixtures";
import { offlineLessonReportFixture } from "../support/offline-report";
import paymentFixture from "../support/paddle-sandbox-fixture.json";
import livePaymentFixture from "../support/paddle-live-webhook-fixture.json";
import { GatewayInterviewAnalyzer } from "../../src/modules/interview/adapters/supabase";
import { interviewHttp } from "../../src/modules/interview/http";
import { interviewCreditAction, reportFunding } from "../../src/modules/interview/credit-http";
import * as gatewayRuntime from "../../src/modules/gateway/adapters/runtime";
import * as identityServer from "../../src/modules/identity/server";

vi.mock("server-only", () => ({}));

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

function intentArgs(user: LocalMember, credits = 3) {
  return { ...product, p_user: user.id, p_key: crypto.randomUUID(), p_credits: credits };
}

async function openIntent(user: LocalMember, credits = 3) {
  const result = await stack.privileged.rpc(
    "interview_credit_checkout_intent",
    intentArgs(user, credits),
  );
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

it("leases checkout creation to one request and rejects a stale Paddle response", async () => {
  const buyer = await stack.member();
  const intent = await openIntent(buyer);
  const scope = { p_user: buyer.id, p_intent: intent };
  const begin = () => stack.privileged.rpc("interview_credit_begin_provider_checkout", scope);
  const finish = (claim: string, transaction: string) =>
    stack.privileged.rpc("interview_credit_finish_provider_checkout", {
      ...scope,
      p_claim: claim,
      p_transaction: transaction,
    });
  const attempts = await Promise.all([begin(), begin()]);
  const first = attempts.find((result) => result.error === null)!;
  const busy = attempts.find((result) => result.error !== null)!;
  expect(first.data).toMatchObject({ state: "claimed", claim: expect.any(String) });
  expect(busy.error?.message).toBe("RF_UNAVAILABLE");
  expect(
    (await buyer.client.rpc("interview_credit_begin_provider_checkout", scope)).error,
  ).toBeTruthy();
  expect(
    (
      await stack.privileged.rpc("interview_credit_begin_provider_checkout", {
        ...scope,
        p_user: other.id,
      })
    ).error?.message,
  ).toBe("RF_NOT_FOUND");

  await stack.sql.query(
    "update public.interview_credit_orders set provider_claim_until=now()-interval '1 second' where id=$1",
    [intent],
  );
  const second = await begin();
  expect(second.error).toBeNull();
  expect(second.data.claim).not.toBe(first.data.claim);
  const oldTransaction = transactionId();
  const transaction = transactionId();
  expect((await finish(first.data.claim, oldTransaction)).error?.message).toBe("RF_CONFLICT");
  expect((await finish(second.data.claim, transaction)).data).toBe(transaction);
  expect((await finish(second.data.claim, transaction)).data).toBe(transaction);
  expect((await finish(second.data.claim, oldTransaction)).error?.message).toBe("RF_CONFLICT");
  expect((await begin()).data).toEqual({ state: "bound", transactionId: transaction });
  const oldReceipt = await stack.privileged.rpc("interview_credit_record_order", {
    ...orderArgs(intent),
    p_transaction: oldTransaction,
  });
  expect(oldReceipt.error?.message).toBe("RF_CONFLICT");
  await balance(buyer, 0);
  const boundReceipt = await stack.privileged.rpc("interview_credit_record_order", {
    ...orderArgs(intent),
    p_transaction: transaction,
  });
  expect(boundReceipt.data).toBe("paid");
  await balance(buyer, 3);
  expect((await begin()).error?.message).toBe("RF_CONFLICT");
});

async function buySandboxCredit(user: LocalMember) {
  const order = orderArgs(await openIntent(user, 1));
  expect((await bind(user, order.p_intent, order.p_transaction)).error).toBeNull();
  expect((await stack.privileged.rpc("interview_credit_record_order", order)).data).toBe("paid");
  return order;
}

async function sealed(user: LocalMember) {
  const started = await stack.request(
    "interviews",
    user,
    "POST",
    {
      locale: "en",
      level: "mid",
      weeklyHours: 1,
    },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  expect(started.status).toBe(201);
  const { id, revision } = (await started.json()).data;
  const saved = await stack.request(`interviews/${id}/answers`, user, "PATCH", {
    expectedRevision: revision,
    answers: { project: "I tested the design on synthetic cases." },
  });
  expect(saved.status).toBe(200);
  const finished = await stack.request(`interviews/${id}/finish`, user, "POST", {
    expectedRevision: (await saved.json()).data.revision,
  });
  expect(finished.status).toBe(200);
  return id as string;
}

async function grantInterview(user: LocalMember) {
  const { rows } = await stack.sql.query(
    "select version from public.consent_policies where purpose='interview'",
  );
  expect(
    (
      await user.client.rpc("identity_grant_consent", {
        p_purpose: "interview",
        p_policy_version: rows[0].version,
      })
    ).error,
  ).toBeNull();
}

async function fillFreeAllowance(user: LocalMember) {
  const {
    rows: [quota],
  } = await stack.sql.query(
    "select weekly_limit from public.quota_policies where feature='interview' and effective_from<=public.identity_week_start(now()) order by effective_from desc limit 1",
  );
  const {
    rows: [usage],
  } = await stack.sql.query(
    "select count(*)::integer as used from public.usage_reservations where user_id=$1 and feature='interview' and period_start=public.identity_week_start(now()) and state in ('reserved','consumed')",
    [user.id],
  );
  for (let index = usage.used; index < quota.weekly_limit; index++) {
    const reserved = await stack.privileged.rpc("identity_reserve_analysis", {
      p_user: user.id,
      p_feature: "interview",
      p_resource_ref: crypto.randomUUID(),
      p_input_version: "fixture",
      p_idempotency_key: crypto.randomUUID(),
    });
    expect(reserved.error).toBeNull();
  }
}

function claim(user: LocalMember, id: string, mode?: boolean) {
  const target = { p_id: id, p_owner: user.id };
  return mode === undefined
    ? stack.privileged.rpc("interview_claim", target)
    : stack.privileged.rpc("interview_claim_with_funding", { ...target, p_test: mode });
}

async function balance(user: LocalMember, expected: number) {
  const result = await user.client.rpc("interview_credit_balance");
  expect(result.error).toBeNull();
  expect(result.data).toEqual({ live: 0, sandbox: expected });
}

function settle(user: LocalMember, id: string, token: string, succeeds: boolean) {
  return stack.privileged.rpc("interview_settle", {
    p_id: id,
    p_owner: user.id,
    p_token: token,
    p_metadata: null,
    p_code: succeeds ? null : "RF_UNAVAILABLE",
    p_report: succeeds ? offlineLessonReportFixture().report : null,
  });
}

it("uses weekly quota first, admits one concurrent paid report and releases a failed hold", async () => {
  const buyer = await stack.member();
  await buySandboxCredit(buyer);
  await grantInterview(buyer);
  const free = await sealed(buyer);
  const freeClaim = await claim(buyer, free, true);
  expect(freeClaim.error).toBeNull();
  expect((await settle(buyer, free, freeClaim.data.token, true)).data).toBe(true);
  await balance(buyer, 1);
  await fillFreeAllowance(buyer);
  const first = await sealed(buyer);
  const second = await sealed(buyer);
  expect((await claim(buyer, first)).error?.message).toBe("RF_QUOTA_EXCEEDED");
  expect((await claim(buyer, first, false)).error?.message).toBe("RF_QUOTA_EXCEEDED");
  expect((await claim(other, first, true)).error?.message).toBe("RF_NOT_FOUND");
  expect(
    (
      await buyer.client.rpc("interview_claim_with_funding", {
        p_id: first,
        p_owner: buyer.id,
        p_test: true,
      })
    ).error,
  ).toBeTruthy();
  const attempts = await Promise.all(
    [first, second].map(async (id) => ({ id, ...(await claim(buyer, id, true)) })),
  );
  const winner = attempts.find((attempt) => attempt.error === null);
  if (!winner) throw Error("Expected a paid report claim");
  expect(attempts.filter((attempt) => attempt.error?.message === "RF_QUOTA_EXCEEDED")).toHaveLength(
    1,
  );
  await balance(buyer, 0);
  const weekly = await stack.sql.query(
    "select count(*)::integer as uses from public.usage_reservations where task_id=$1",
    [winner.data.taskId],
  );
  expect(weekly.rows[0].uses).toBe(0);
  expect((await settle(buyer, winner.id, winner.data.token, false)).data).toBe(true);
  await balance(buyer, 1);
  const retry = await claim(buyer, winner.id, true);
  expect(retry.error).toBeNull();
  expect(retry.data.taskId).not.toBe(winner.data.taskId);
  expect((await settle(buyer, winner.id, winner.data.token, true)).data).toBe(false);
  expect((await settle(buyer, winner.id, retry.data.token, true)).data).toBe(true);
  expect((await claim(buyer, winner.id, true)).data).toEqual({ completed: true });
  await balance(buyer, 0);
});

it("fences stale leases and blocks publication when a held order is refunded", async () => {
  const buyer = await stack.member();
  const order = await buySandboxCredit(buyer);
  const session = await sealed(buyer);
  expect((await claim(buyer, session, true)).error?.message).toBe("RF_CONSENT_REQUIRED");
  await grantInterview(buyer);
  await fillFreeAllowance(buyer);
  const first = await claim(buyer, session, true);
  expect(first.error).toBeNull();
  await stack.sql.query(
    "update public.interview_sessions set lease_until=now()-interval '1 second' where id=$1",
    [session],
  );
  await stack.sql.query(
    "update public.interview_credit_report_uses set hold_until=now()-interval '1 second' where task_id=$1",
    [first.data.taskId],
  );
  await balance(buyer, 1);
  expect((await settle(buyer, session, first.data.token, true)).data).toBe(false);
  const second = await claim(buyer, session, true);
  expect(second.error).toBeNull();
  expect(second.data.taskId).not.toBe(first.data.taskId);
  const refund = { ...order, p_refunded_at: new Date().toISOString() };
  expect((await stack.privileged.rpc("interview_credit_record_order", refund)).data).toBe(
    "refunded",
  );
  expect((await settle(buyer, session, second.data.token, true)).data).toBe(false);
  await balance(buyer, 0);
  const read = await stack.request(`interviews/${session}`, buyer);
  expect((await read.json()).data).toMatchObject({ state: "sealed", report: null });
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

it("accepts only a signed Paddle notice for the exact sandbox checkout", async () => {
  const buyer = await stack.member();
  const order = orderArgs(await openIntent(buyer));
  expect((await bind(buyer, order.p_intent, order.p_transaction)).error).toBeNull();
  const notice = {
    event_type: "transaction.completed",
    occurred_at: new Date().toISOString(),
    data: {
      id: order.p_transaction,
      status: "completed",
      collection_mode: "automatic",
      currency_code: "USD",
      billed_at: order.p_ordered_at,
      custom_data: { rolefoundry_intent: order.p_intent },
      items: [
        {
          quantity: 1,
          price: {
            id: product.p_price,
            billing_cycle: null,
            unit_price: { amount: "1200", currency_code: "USD" },
          },
        },
      ],
      details: { totals: { discount: "0", total: "1248" } },
    },
  };
  const body = JSON.stringify(notice, null, 2);
  const signed = (value: string, timestamp = Math.floor(Date.now() / 1000)) => {
    const signature = createHmac("sha256", paymentFixture.ROLEFOUNDRY_PADDLE_SANDBOX_WEBHOOK_SECRET)
      .update(`${timestamp}:${value}`)
      .digest("hex");
    return `ts=${timestamp};h1=${signature}`;
  };
  const webhook = (value: string, signature: string) =>
    fetch(stack.origin + "/api/v1/interviews/paddle-webhook", {
      method: "POST",
      body: value,
      headers: { "Content-Type": "application/json", "Paddle-Signature": signature },
    });
  expect((await webhook(body.replace("1248", "1238"), signed(body))).status).toBe(403);
  expect((await webhook(body, signed(body, Math.floor(Date.now() / 1000) - 30))).status).toBe(403);
  const wrong = JSON.stringify({ ...notice, data: { ...notice.data, id: transactionId() } });
  expect((await webhook(wrong, signed(wrong))).status).toBe(409);
  await balance(buyer, 0);
  const statusUrl = `interviews/credit-wallet?transactionId=${order.p_transaction}`;
  expect((await stack.request(statusUrl)).status).toBe(401);
  const check = async (examine: LocalMember, endpoint = statusUrl) => {
    const response = await stack.request(endpoint, examine);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    return (await response.json()).data.confirmation;
  };
  expect(await check(buyer)).toBe("pending");
  expect(await check(other)).toBe("unknown");
  expect(await check(buyer, `interviews/credit-wallet?transactionId=${transactionId()}`)).toBe(
    "unknown",
  );
  const first = await webhook(body, signed(body));
  expect(first.status).toBe(200);
  expect(first.headers.get("cache-control")).toBe("no-store");
  expect((await webhook(body, signed(body))).status).toBe(200);
  expect(await check(buyer)).toBe("confirmed");
  expect(await check(other)).toBe("unknown");
  expect((await stack.request("interviews/credit-wallet")).status).toBe(401);
  const wallet = await stack.request("interviews/credit-wallet", buyer);
  expect(wallet.headers.get("cache-control")).toBe("no-store");
  expect((await wallet.json()).data).toEqual({
    mode: "sandbox",
    ownerId: buyer.id,
    clientToken: paymentFixture.ROLEFOUNDRY_PADDLE_SANDBOX_CLIENT_TOKEN,
    available: 3,
    offer: { credits: 3, currency: "USD", subtotalMinor: 1200 },
  });
  expect(
    (
      await stack.request(
        "interviews/credit-checkout",
        buyer,
        "POST",
        {},
        {
          Origin: "https://external.invalid",
        },
      )
    ).status,
  ).toBe(403);
  const expectedOffer = { credits: 3, currency: "USD", subtotalMinor: 1200 };
  const checkout = (expectedOwnerId: string, offer = expectedOffer, key = crypto.randomUUID()) =>
    stack.request(
      "interviews/credit-checkout",
      buyer,
      "POST",
      { expectedOwnerId, expectedOffer: offer },
      { "Idempotency-Key": key },
    );
  expect((await checkout(crypto.randomUUID())).status).toBe(403);
  const staleKey = crypto.randomUUID();
  const stale = await checkout(buyer.id, { ...expectedOffer, subtotalMinor: 1100 }, staleKey);
  expect(stale.status).toBe(409);
  expect((await stale.json()).error.code).toBe("RF_CONFLICT");
  const orders = await stack.sql.query(
    "select id from public.interview_credit_orders where user_id=$1 and request_key=$2",
    [buyer.id, staleKey],
  );
  expect(orders.rows).toEqual([]);
  // The fixture server has no approved AI report gateway. It cannot create a chargeable draft.
  expect((await checkout(buyer.id)).status).toBe(503);
  const refund = await stack.privileged.rpc("interview_credit_record_order", {
    ...order,
    p_refunded_at: new Date().toISOString(),
  });
  expect(refund.error).toBeNull();
  expect(await check(buyer)).toBe("refunded");
  expect(await check(other)).toBe("unknown");
  await balance(buyer, 0);
});

it("reconciles a missing sandbox receipt only for its owner and records it once", async () => {
  const buyer = await stack.member();
  const purchase = orderArgs(await openIntent(buyer));
  expect((await bind(buyer, purchase.p_intent, purchase.p_transaction)).error).toBeNull();
  for (const [name, value] of Object.entries(paymentFixture)) vi.stubEnv(name, value);
  const realFetch = globalThis.fetch;
  let providerStatus = "paid";
  let providerReads = 0;
  vi.stubGlobal("fetch", (input: RequestInfo | URL, options?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.hostname !== "sandbox-api.paddle.com") return realFetch(input, options);
    providerReads++;
    expect(options?.method).toBe("GET");
    expect(url.pathname).toBe(`/transactions/${purchase.p_transaction}`);
    expect(url.searchParams.get("include")).toBe("adjustments");
    return Promise.resolve(
      Response.json({
        data: {
          id: purchase.p_transaction,
          status: providerStatus,
          collection_mode: "automatic",
          currency_code: purchase.p_currency,
          billed_at: purchase.p_ordered_at,
          custom_data: { rolefoundry_intent: purchase.p_intent },
          items: [
            {
              quantity: 1,
              price: {
                id: purchase.p_price,
                billing_cycle: null,
                unit_price: {
                  amount: String(purchase.p_subtotal),
                  currency_code: purchase.p_currency,
                },
              },
            },
          ],
          details: { totals: { discount: "0", total: "1248" } },
        },
      }),
    );
  });
  type Actor = NonNullable<Parameters<typeof interviewCreditAction>[2]>;
  const reconcile = (user: LocalMember, expectedOwnerId = user.id) =>
    interviewCreditAction(
      new Request(stack.origin + "/api/v1/interviews/credit-reconcile/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedOwnerId, transactionId: purchase.p_transaction }),
      }),
      "credit-reconcile",
      {
        ownerId: user.id,
        identity: { client: user.client, privileged: () => stack.privileged } as Actor["identity"],
      },
    );
  try {
    await expect(reconcile(other)).rejects.toMatchObject({ status: 404 });
    await expect(reconcile(buyer, other.id)).rejects.toMatchObject({ status: 403 });
    expect(providerReads).toBe(0);
    await expect(reconcile(buyer)).resolves.toMatchObject({ confirmation: "pending" });
    await balance(buyer, 0);
    providerStatus = "completed";
    await expect(reconcile(buyer)).resolves.toMatchObject({ confirmation: "confirmed" });
    await expect(reconcile(buyer)).resolves.toMatchObject({ confirmation: "confirmed" });
    await balance(buyer, 3);
    expect(providerReads).toBe(2);
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});

it("shows the signed-in owner's most recent confirmed sandbox purchases and full refunds", async () => {
  const buyer = await stack.member();
  const foreign = await stack.member();
  await stack.sql.query(
    `insert into public.interview_credit_orders (user_id,request_key,merchant_scope,price_id,test_mode,
      credits,currency,subtotal_minor,created_at,expires_at,transaction_id,ordered_at,refunded_at)
    select $1,gen_random_uuid(),'history-fixture',$3,true,
      3,'JPY',1200+n,observed_at,observed_at+interval '1 hour',
      'txn_'||left(md5(gen_random_uuid()::text),26),observed_at+interval '1 minute',
      case when n=22 then observed_at+interval '2 minutes' end
    from generate_series(1,22) n
    cross join lateral (select now()-(50-n)*interval '1 minute' as observed_at) times
    union all
    select x.user_id,gen_random_uuid(),'history-fixture',$3,x.test_mode,
      5,'USD',8844,now()-interval '2 minutes',now()+interval '1 hour',
      'txn_'||left(md5(gen_random_uuid()::text),26),now()-interval '1 minute',null::timestamptz
    from (values ($1::uuid,false),($2::uuid,true)) as x(user_id,test_mode)`,
    [buyer.id, foreign.id, product.p_price],
  );
  await openIntent(buyer);

  const endpoint = "interviews/credit-history";
  expect((await stack.request(endpoint)).status).toBe(401);
  const response = await stack.request(endpoint, buyer);
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  const history = (await response.json()).data;
  expect(history).toMatchObject({ mode: "sandbox", ownerId: buyer.id });
  expect(history.orders.map((order: { subtotalMinor: number }) => order.subtotalMinor)).toEqual(
    Array.from({ length: 20 }, (_, index) => 1222 - index),
  );
  expect(history.orders[0]).toEqual({
    credits: 3,
    currency: "JPY",
    subtotalMinor: 1222,
    orderedAt: expect.any(String),
    refundedAt: expect.any(String),
  });
  expect(history.orders[1].refundedAt).toBeNull();
  const otherResponse = await stack.request(endpoint, foreign);
  expect((await otherResponse.json()).data).toMatchObject({
    ownerId: foreign.id,
    orders: [{ currency: "USD", subtotalMinor: 8844 }],
  });
});

it("isolates confirmation and history by payment mode, merchant, and wallet owner", async () => {
  const buyer = await stack.member();
  const foreign = await stack.member();
  const transaction = transactionId();
  const merchant = "mode-isolation-fixture";
  const sandboxInput = { ...intentArgs(buyer), p_merchant: merchant };
  const liveProduct = {
    ...product,
    p_merchant: merchant,
    p_test: false,
    p_currency: "EUR",
    p_subtotal: 1800,
  };
  const [sandbox, live] = await Promise.all(
    [sandboxInput, { ...intentArgs(buyer, 5), ...liveProduct }].map((input) =>
      stack.privileged.rpc("interview_credit_checkout_intent", input),
    ),
  );
  expect(sandbox.error).toBeNull();
  expect(live.error).toBeNull();
  for (const order of [sandbox, live])
    expect((await bind(buyer, order.data.intentId, transaction)).error).toBeNull();
  const settled = {
    ...liveProduct,
    p_intent: live.data.intentId,
    p_transaction: transaction,
    p_ordered_at: new Date().toISOString(),
    p_refunded_at: null as string | null,
  };
  const livePayment = await stack.privileged.rpc("interview_credit_record_order", settled);
  expect(livePayment.error).toBeNull();
  expect(livePayment.data).toBe("paid");
  const confirmation = { p_merchant: merchant, p_transaction: transaction };
  const confirm = (p_test: boolean | null, user = buyer, p_merchant = merchant) =>
    user.client.rpc("interview_credit_confirmation", { ...confirmation, p_merchant, p_test });
  const history = (p_test: boolean | null, user = buyer) =>
    user.client.rpc("interview_credit_history", { p_test });
  expect((await confirm(true)).data).toBe("pending");
  expect((await confirm(false)).data).toBe("confirmed");
  expect((await confirm(false, foreign)).data).toBe("unknown");
  expect((await confirm(false, buyer, "different-merchant")).data).toBe("unknown");
  expect((await confirm(null)).data).toBe("unknown");
  expect((await history(false)).data).toEqual([
    {
      credits: 5,
      currency: "EUR",
      subtotalMinor: 1800,
      orderedAt: expect.any(String),
      refundedAt: null,
    },
  ]);
  expect((await history(true)).data).toEqual([]);
  expect((await history(null)).data).toEqual([]);
  expect((await history(false, foreign)).data).toEqual([]);
  const { rows: privileges } = await stack.sql.query(
    "select has_function_privilege('anon','public.interview_credit_confirmation(text,text,boolean)','EXECUTE') as confirmation, has_function_privilege('anon','public.interview_credit_history(boolean)','EXECUTE') as history",
  );
  expect(privileges[0]).toEqual({ confirmation: false, history: false });
  expect((await buyer.client.rpc("interview_credit_sandbox_confirmation", confirmation)).data).toBe(
    "pending",
  );
  expect((await buyer.client.rpc("interview_credit_sandbox_history")).data).toEqual([]);
  expect((await buyer.client.rpc("interview_credit_balance")).data).toEqual({
    live: 5,
    sandbox: 0,
  });

  const refund = await stack.privileged.rpc("interview_credit_record_order", {
    ...settled,
    p_refunded_at: new Date().toISOString(),
  });
  expect(refund.error).toBeNull();
  expect(refund.data).toBe("refunded");
  expect((await confirm(false)).data).toBe("refunded");
  expect((await confirm(true)).data).toBe("pending");
  expect((await history(false)).data[0].refundedAt).toEqual(expect.any(String));
  expect((await buyer.client.rpc("interview_credit_balance")).data).toEqual({
    live: 0,
    sandbox: 0,
  });
});

it("keeps live credits readable and redeemable after checkout is paused", async () => {
  const buyer = await stack.member();
  const liveProduct = {
    ...product,
    p_test: false,
    p_merchant: livePaymentFixture.ROLEFOUNDRY_PADDLE_LIVE_MERCHANT,
    p_price: livePaymentFixture.ROLEFOUNDRY_PADDLE_LIVE_PRICE,
    p_subtotal: Number(livePaymentFixture.ROLEFOUNDRY_PADDLE_LIVE_SUBTOTAL),
  };
  const opened = await stack.privileged.rpc("interview_credit_checkout_intent", {
    ...intentArgs(buyer, 4),
    ...liveProduct,
  });
  expect(opened.error).toBeNull();
  const order = { ...orderArgs(opened.data.intentId), ...liveProduct };
  expect((await bind(buyer, order.p_intent, order.p_transaction)).error).toBeNull();
  const body = JSON.stringify({
    event_type: "transaction.completed",
    occurred_at: order.p_ordered_at,
    data: {
      id: order.p_transaction,
      status: "completed",
      collection_mode: "automatic",
      currency_code: order.p_currency,
      billed_at: order.p_ordered_at,
      custom_data: { rolefoundry_intent: order.p_intent },
      items: [
        {
          quantity: 1,
          price: {
            id: order.p_price,
            billing_cycle: null,
            unit_price: { amount: String(order.p_subtotal), currency_code: order.p_currency },
          },
        },
      ],
      details: { totals: { discount: "0", total: "1680" } },
    },
  });
  for (const [name, value] of Object.entries(livePaymentFixture)) vi.stubEnv(name, value);
  const identity = {
    client: buyer.client,
    privileged: () => stack.privileged,
    config: { appOrigin: stack.origin },
    service: {
      currentActor: async () => ({ userId: buyer.id }),
      usage: async (actor: { userId: string }) => {
        expect(actor.userId).toBe(buyer.id);
        const result = await buyer.client.rpc("identity_usage");
        expect(result.error).toBeNull();
        return result.data;
      },
      policies: async () => [{ purpose: "interview", recipients: ["fixture"] }],
    },
  } as unknown as Awaited<ReturnType<typeof identityServer.identityContext>>;
  const context = vi.spyOn(identityServer, "identityContext").mockResolvedValue(identity);
  vi.stubEnv("ROLEFOUNDRY_INTERVIEW_CREDIT_LIVE_ENABLED", "false");
  vi.stubEnv(
    "ROLEFOUNDRY_AI_POLICY",
    JSON.stringify({
      routes: {
        "interview.report": {
          primary: { adapter: "fixture", model: "fixture", recipients: ["fixture"] },
          deadlineMs: 1000,
          primaryAttempts: 1,
          maxInputChars: 200,
          maxOutputTokens: 16,
          concurrency: 1,
        },
      },
    }),
  );
  const runtime = vi.spyOn(gatewayRuntime, "gatewayRuntimeFromEnvironment").mockReturnValue({
    gateway: null,
    recorder: { record: async () => {} },
    enabled: (purpose) => purpose === "interview.report",
  });
  const analyzer = vi
    .spyOn(GatewayInterviewAnalyzer.prototype, "analyze")
    .mockImplementation(async (session, _owner, taskId) => ({
      feedback: offlineLessonReportFixture().report!.feedback,
      provider: "fixture",
      model: "fixture",
      code: null,
      metadata: {
        state: "succeeded",
        purpose: "interview.report",
        taskId,
        inputVersion: String(session.revision),
        templateVersion: "interview-report-v1",
        provider: "fixture",
        model: "fixture",
        code: null,
        attempts: [],
        usage: { inputTokens: 0, outputTokens: 0 },
        costMicros: null,
        latencyMs: 0,
      },
    }));
  const send = (secret: string) => {
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = createHmac("sha256", secret).update(`${timestamp}:${body}`).digest("hex");
    return interviewCreditAction(
      new Request(stack.origin + "/api/v1/interviews/paddle-webhook/", {
        method: "POST",
        body,
        headers: {
          "Content-Type": "application/json",
          "Paddle-Signature": `ts=${timestamp};h1=${signature}`,
        },
      }),
      "paddle-webhook",
    );
  };
  try {
    await expect(
      send(paymentFixture.ROLEFOUNDRY_PADDLE_SANDBOX_WEBHOOK_SECRET),
    ).rejects.toMatchObject({ status: 403 });
    expect(context).not.toHaveBeenCalled();
    await expect(send(livePaymentFixture.ROLEFOUNDRY_PADDLE_LIVE_WEBHOOK_SECRET)).resolves.toEqual({
      received: true,
    });
    await expect(send(livePaymentFixture.ROLEFOUNDRY_PADDLE_LIVE_WEBHOOK_SECRET)).resolves.toEqual({
      received: true,
    });
    expect((await buyer.client.rpc("interview_credit_balance")).data).toEqual({
      live: 4,
      sandbox: 0,
    });
    // The existing balance remains usable even if payment credentials are rotated out.
    vi.stubEnv("ROLEFOUNDRY_PADDLE_LIVE_API_KEY", undefined);
    await expect(reportFunding(buyer.client)).resolves.toEqual({ mode: "live", available: 4 });
    const budgetUrl = stack.origin + "/api/v1/interviews/report-budget/";
    const plan = () => interviewHttp(
      new Request(budgetUrl, { headers: { Origin: stack.origin } }),
      ["report-budget"],
    );
    const before = await buyer.client.rpc("identity_usage");
    const budget = await plan();
    expect(budget.status).toBe(200);
    expect(budget.headers.get("cache-control")).toBe("no-store");
    expect((await budget.json()).data).toEqual({
      ownerId: buyer.id,
      allowance: before.data.find((item: { feature: string }) => item.feature === "interview"),
      funding: { mode: "live", available: 4 },
    });
    expect((await buyer.client.rpc("identity_usage")).data).toEqual(before.data);
    expect(analyzer).not.toHaveBeenCalled();
    const readWallet = () =>
      interviewCreditAction(
        new Request(stack.origin + "/api/v1/interviews/credit-wallet/"),
        "credit-wallet",
        { identity, ownerId: buyer.id },
      );
    await expect(readWallet()).resolves.toEqual({
      mode: "live",
      ownerId: buyer.id,
      available: 4,
      checkoutPaused: true,
    });
    await grantInterview(buyer);
    await fillFreeAllowance(buyer);
    const session = await sealed(buyer);
    const reportUrl = stack.origin + "/api/v1/interviews/" + session + "/report/";
    const report = (expectedCreditMode: "sandbox" | "live") =>
      interviewHttp(
        new Request(reportUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json", Origin: stack.origin },
          body: JSON.stringify({ usePurchasedCredit: true, expectedCreditMode }),
        }),
        [session, "report"],
      );
    expect((await report("sandbox")).status).toBe(409);
    expect(analyzer).not.toHaveBeenCalled();
    const redeemed = await report("live");
    expect(redeemed.status).toBe(200);
    expect((await redeemed.json()).data.state).toBe("completed");
    await expect(readWallet()).resolves.toMatchObject({ available: 3, checkoutPaused: true });
    expect(analyzer).toHaveBeenCalledTimes(1);
  } finally {
    runtime.mockRestore();
    analyzer.mockRestore();
    context.mockRestore();
    vi.unstubAllEnvs();
  }
});

it("creates and reconciles an explicitly approved live order without mixing wallets", async () => {
  const buyer = await stack.member();
  const other = await stack.member();
  const clientToken = "live_000000000000000000000001";
  const transactionId = "txn_91234567890123456789012345";
  const price = livePaymentFixture.ROLEFOUNDRY_PADDLE_LIVE_PRICE;
  const offer = { credits: 4, currency: "USD", subtotalMinor: 1600 };
  const key = crypto.randomUUID();
  const realFetch = globalThis.fetch;
  const apiCalls: string[] = [];
  let intent: string | undefined;
  for (const [name, value] of Object.entries(livePaymentFixture)) vi.stubEnv(name, value);
  vi.stubEnv("ROLEFOUNDRY_INTERVIEW_CREDIT_LIVE_ENABLED", "true");
  vi.stubEnv("ROLEFOUNDRY_PADDLE_LIVE_CLIENT_TOKEN", clientToken);
  vi.stubGlobal("fetch", (input: RequestInfo | URL, options?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (!url.hostname.endsWith(".paddle.com")) return realFetch(input, options);
    expect(url.hostname).toBe("api.paddle.com");
    apiCalls.push(options?.method ?? "");
    if (options?.method === "POST") {
      expect(url.pathname).toBe("/transactions");
      const payload = JSON.parse(String(options.body));
      expect(payload.items).toEqual([{ price_id: price, quantity: 1 }]);
      intent = payload.custom_data.rolefoundry_intent;
      expect(intent).toMatch(/^[\da-f-]{36}$/);
    } else {
      expect(url.pathname).toBe(`/transactions/${transactionId}`);
    }
    return Promise.resolve(
      Response.json({
        data: {
          id: transactionId,
          status: options?.method === "POST" ? "draft" : "completed",
          collection_mode: "automatic",
          discount_id: null,
          currency_code: "USD",
          billed_at: new Date().toISOString(),
          custom_data: { rolefoundry_intent: intent },
          items: [
            {
              quantity: 1,
              price: {
                id: price,
                billing_cycle: null,
                unit_price: { amount: "1600", currency_code: "USD" },
              },
            },
          ],
          details: {
            totals: { currency_code: "USD", subtotal: "1600", discount: "0", total: "1680" },
          },
        },
      }),
    );
  });
  type Action = Parameters<typeof interviewCreditAction>[1];
  type Actor = NonNullable<Parameters<typeof interviewCreditAction>[2]>;
  const call = (user: LocalMember, action: Action, body?: Record<string, unknown>) =>
    interviewCreditAction(
      new Request(
        stack.origin + "/api/v1/interviews/" + action + "/",
        body && {
          method: "POST",
          headers: { "Content-Type": "application/json", "Idempotency-Key": key },
          body: JSON.stringify({ expectedOwnerId: user.id, ...body }),
        },
      ),
      action,
      {
        ownerId: user.id,
        identity: { client: user.client, privileged: () => stack.privileged } as Actor["identity"],
        reportEnabled: async () => true,
      },
    );
  try {
    await expect(reportFunding(buyer.client)).resolves.toEqual({ mode: "live", available: 0, offer });
    await expect(call(buyer, "credit-wallet")).resolves.toEqual({
      mode: "live",
      ownerId: buyer.id,
      clientToken,
      available: 0,
      offer,
    });
    await expect(call(buyer, "credit-checkout", { expectedOffer: offer })).rejects.toMatchObject({
      status: 409,
    });
    await expect(
      call(buyer, "credit-checkout", { expectedMode: "sandbox", expectedOffer: offer }),
    ).rejects.toMatchObject({ status: 409 });
    expect(apiCalls).toEqual([]);
    const checkout = { expectedMode: "live", expectedOffer: offer };
    await expect(call(buyer, "credit-checkout", checkout)).resolves.toEqual({
      mode: "live",
      ownerId: buyer.id,
      transactionId,
    });
    await expect(call(buyer, "credit-checkout", checkout)).resolves.toMatchObject({
      transactionId,
    });
    vi.stubEnv("ROLEFOUNDRY_INTERVIEW_CREDIT_LIVE_ENABLED", "false");
    await expect(call(buyer, "credit-checkout", checkout)).rejects.toMatchObject({ status: 503 });
    const reconcile = { transactionId, expectedMode: "live" };
    await expect(call(other, "credit-reconcile", reconcile)).rejects.toMatchObject({ status: 404 });
    expect(apiCalls).toEqual(["POST"]);
    const legacyClaim = await stack.privileged.rpc("interview_credit_begin_provider_checkout", {
      p_user: buyer.id,
      p_intent: intent,
    });
    expect(legacyClaim.error?.message).toBe("RF_NOT_FOUND");
    await expect(call(buyer, "credit-reconcile", reconcile)).resolves.toMatchObject({
      mode: "live",
      confirmation: "confirmed",
    });
    await expect(call(buyer, "credit-wallet")).resolves.toMatchObject({ available: 4 });
    await expect(call(buyer, "credit-history")).resolves.toMatchObject({
      mode: "live",
      orders: [offer],
    });
    await expect(call(other, "credit-history")).resolves.toMatchObject({
      mode: "live",
      orders: [],
    });
    expect((await buyer.client.rpc("interview_credit_balance")).data).toEqual({
      live: 4,
      sandbox: 0,
    });
    expect(apiCalls).toEqual(["POST", "GET"]);
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
