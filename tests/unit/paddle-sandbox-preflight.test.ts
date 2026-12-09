import { expect, it, vi } from "vitest";
import {
  checkPaddleHost,
  checkPaddleLiveLaunch,
  checkPaddleLiveOffer,
  checkPaddleLiveReadiness,
  checkPaddleLiveWebhook,
  checkPaddleSandbox,
} from "../../scripts/lib/paddle-sandbox-preflight";
import fixture from "../support/paddle-sandbox-fixture.json";

vi.mock("server-only", () => ({}));

const sandboxOrigin = "https://sandbox-api.paddle.com";
const appOrigin = "https://billing-sandbox.example.test";
const env = { ...fixture, ROLEFOUNDRY_APP_ORIGIN: appOrigin };
const address = `${appOrigin}/api/v1/interviews/paddle-webhook/`;
const destination = {
  type: "url",
  destination: address,
  active: true,
  api_version: 1,
  traffic_source: "all",
  include_sensitive_fields: false,
  subscribed_events: ["transaction.completed", "adjustment.created", "adjustment.updated"].map(
    (name) => ({ name }),
  ),
  endpoint_secret_key: fixture.ROLEFOUNDRY_PADDLE_SANDBOX_WEBHOOK_SECRET,
};
const productId = "pro_01234567890123456789012345";
const price = {
  id: fixture.ROLEFOUNDRY_PADDLE_SANDBOX_PRICE,
  product_id: productId,
  type: "standard",
  status: "active",
  billing_cycle: null,
  trial_period: null,
  unit_price: { amount: fixture.ROLEFOUNDRY_PADDLE_SANDBOX_SUBTOTAL, currency_code: "USD" },
  unit_price_overrides: [],
  quantity: { minimum: 1, maximum: 1 },
  product: { id: productId, status: "active" },
};
const more = `${sandboxOrigin}/notification-settings?after=ntfset_01234567890123456789012345`;
function page(data: object[], next = more, hasMore = false) {
  return { data, meta: { pagination: { next, has_more: hasMore } } };
}

it("checks the sandbox configuration with read-only requests and matches a paginated webhook", async () => {
  const read = vi.fn<typeof fetch>().mockImplementation(async (input) => {
    const url = new URL(String(input));
    if (url.pathname.startsWith("/prices/")) return Response.json({ data: price });
    if (url.pathname === "/settings/checkout-url")
      return Response.json({ data: { default_url: appOrigin + "/interviews/" } });
    return Response.json(
      url.searchParams.has("after") ? page([destination]) : page([], more, true),
    );
  });
  const credential = "local-diagnostic-credential-for-tests";
  const result = await checkPaddleSandbox(
    { ...env, ROLEFOUNDRY_PADDLE_SANDBOX_PREFLIGHT_API_KEY: credential },
    read,
  );
  expect(result.map(({ ok }) => ok)).toEqual([true, true, true]);
  expect(read).toHaveBeenCalledTimes(4);
  for (const [url, request] of read.mock.calls) {
    expect(new URL(String(url)).origin).toBe(sandboxOrigin);
    expect(request).toMatchObject({
      method: "GET",
      redirect: "error",
      headers: { Authorization: `Bearer ${credential}` },
    });
    expect(request?.body).toBeUndefined();
  }
  expect(JSON.stringify(result)).not.toContain(destination.endpoint_secret_key);
});

it("reports billing, link, and notification mismatches while keeping secrets out of output", async () => {
  const read: typeof fetch = async (input) => {
    const { pathname } = new URL(String(input));
    if (pathname.startsWith("/prices/"))
      return Response.json({
        data: {
          ...price,
          unit_price_overrides: [{ unit_price: { amount: "1500", currency_code: "USD" } }],
        },
      });
    if (pathname === "/settings/checkout-url")
      return Response.json({ data: { default_url: "https://other.example.test" } });
    return Response.json(
      page([
        { ...destination, traffic_source: "simulation", endpoint_secret_key: "unrelated-secret" },
      ]),
    );
  };
  const result = await checkPaddleSandbox(env, read);
  expect(result.map(({ ok }) => ok)).toEqual([false, false, false]);
  expect(result.map(({ detail }) => detail)).toEqual([
    expect.stringContaining("amount and currency"),
    expect.stringContaining("sandbox application origin"),
    expect.stringContaining("platform webhook"),
  ]);
  expect(JSON.stringify(result)).not.toContain("unrelated-secret");
});

it("stops before a provider call when the deployment is disabled or the origin is unsuitable", async () => {
  const read = vi.fn<typeof fetch>();
  for (const settings of [
    { ...env, ROLEFOUNDRY_INTERVIEW_CREDIT_MODE: "live" },
    { ...env, ROLEFOUNDRY_APP_ORIGIN: appOrigin + "/unexpected" },
    { ...env, ROLEFOUNDRY_PADDLE_SANDBOX_PREFLIGHT_API_KEY: "pdl_live_apikey_fixture_for_tests" },
  ]) {
    expect(await checkPaddleSandbox(settings, read)).toMatchObject([{ ok: false }]);
  }
  expect(read).not.toHaveBeenCalled();
});

it("refuses off-origin pagination and reports read permission failures without response bodies", async () => {
  const read = vi
    .fn<typeof fetch>()
    .mockImplementation(async (input) =>
      String(input).includes("/notification-settings")
        ? Response.json(page([], "https://other.example.test/notification-settings", true))
        : new Response("private diagnostic details", { status: 403 }),
    );
  const result = await checkPaddleSandbox(env, read);
  expect(result.map(({ detail }) => detail)).toEqual([
    expect.stringContaining("HTTP 403"),
    expect.stringContaining("HTTP 403"),
    expect.stringContaining("pagination limit"),
  ]);
  expect(read).toHaveBeenCalledTimes(3);
  expect(JSON.stringify(result)).not.toContain("private diagnostic details");
});

it("probes an HTTPS deployment without credentials and verifies the advertised webhook method", async () => {
  const probe = vi
    .fn<typeof fetch>()
    .mockImplementation(async (_url, request) =>
      request?.method === "OPTIONS"
        ? new Response(null, { status: 204, headers: { allow: "OPTIONS, POST" } })
        : new Response(null, { status: 200 }),
    );
  expect((await checkPaddleHost(appOrigin, probe)).map(({ ok }) => ok)).toEqual([true, true]);
  expect(probe.mock.calls.map(([url, request]) => [url, request?.method])).toEqual([
    [appOrigin + "/interviews/", "HEAD"],
    [address, "OPTIONS"],
  ]);
  for (const [, request] of probe.mock.calls) {
    expect(request).toMatchObject({ credentials: "omit", redirect: "manual" });
    expect(request?.headers).toBeUndefined();
    expect(request?.body).toBeUndefined();
  }
});

it("identifies deployment protection and an unadvertised POST without leaking its redirect URL", async () => {
  const probe = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: { location: "https://login.example.test/?private=redacted-fixture" },
      }),
    )
    .mockResolvedValueOnce(new Response(null, { status: 204, headers: { allow: "GET" } }));
  const results = await checkPaddleHost(appOrigin, probe);
  expect(results).toMatchObject([
    { ok: false, detail: expect.stringContaining("HTTP 302") },
    { ok: false, detail: expect.stringContaining("does not advertise POST") },
  ]);
  expect(probe).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(results)).not.toContain("redacted-fixture");
  expect(await checkPaddleHost(appOrigin + "/a/path", probe)).toMatchObject([{ ok: false }]);
  expect(probe).toHaveBeenCalledTimes(2);
});

const liveOrigin = "https://api.paddle.com";
const liveKey = "pdl_live_apikey_local_readiness_fixture";
const liveSettings = { ...env, ROLEFOUNDRY_PADDLE_LIVE_READINESS_API_KEY: liveKey };

const liveWebhookSecret = "authored-live-notification-secret-for-tests";
const liveWebhookSettings = {
  ...liveSettings,
  ROLEFOUNDRY_PADDLE_LIVE_WEBHOOK_SECRET: liveWebhookSecret,
};
const liveDestination = { ...destination, endpoint_secret_key: liveWebhookSecret };
const liveNext = `${liveOrigin}/notification-settings?after=local-fixture`;

it("finds a matching live purchase and refund webhook using only the live read key", async () => {
  const read = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(page([], liveNext, true)))
    .mockResolvedValueOnce(Response.json(page([liveDestination], liveNext)));

  const results = await checkPaddleLiveWebhook(liveWebhookSettings, read);
  expect(results).toMatchObject([{ name: "live purchase and refund notifications", ok: true }]);
  expect(read).toHaveBeenCalledTimes(2);
  expect(read.mock.calls.map(([url]) => url)).toEqual([
    `${liveOrigin}/notification-settings?per_page=200`,
    liveNext,
  ]);
  for (const [, request] of read.mock.calls) {
    expect(request).toMatchObject({
      method: "GET",
      redirect: "error",
      headers: { Authorization: `Bearer ${liveKey}` },
    });
    expect(request?.body).toBeUndefined();
  }
  expect(JSON.stringify(results)).not.toContain(liveWebhookSecret);
});

it("rejects simulation-only, missing refund updates, wrong URL or mismatched webhook secret", async () => {
  const read = vi.fn<typeof fetch>().mockResolvedValue(
    Response.json(
      page(
        [
          { ...liveDestination, traffic_source: "simulation" },
          { ...liveDestination, subscribed_events: liveDestination.subscribed_events.slice(0, 2) },
          { ...liveDestination, destination: "https://another.example.test/webhook" },
          { ...liveDestination, endpoint_secret_key: "other-authored-notification-secret" },
        ],
        liveNext,
      ),
    ),
  );

  const results = await checkPaddleLiveWebhook(liveWebhookSettings, read);
  expect(results).toMatchObject([
    { ok: false, detail: expect.stringContaining("platform webhook") },
  ]);
  expect(JSON.stringify(results)).not.toMatch(/authored-notification-secret|another.example.test/);
});

it("stops without live webhook inputs and refuses provider pagination back to sandbox", async () => {
  const read = vi.fn<typeof fetch>().mockResolvedValue(Response.json(page([], more, true)));
  expect(await checkPaddleLiveWebhook(liveSettings, read)).toMatchObject([{ ok: false }]);
  expect(read).not.toHaveBeenCalled();
  expect(await checkPaddleLiveWebhook(liveWebhookSettings, read)).toMatchObject([
    { ok: false, detail: expect.stringContaining("pagination limit") },
  ]);
  expect(read).toHaveBeenCalledTimes(1);
});

it("checks live onboarding, the exact approved domain and the default payment link using only GET", async () => {
  const next = `${liveOrigin}/checkout-domains?after=local-fixture`;
  const read = vi.fn<typeof fetch>().mockImplementation(async (input) => {
    const url = new URL(String(input));
    if (url.pathname === "/verifications") {
      expect(url.searchParams.get("verification_type")).toBe("onboarding");
      return Response.json({ data: [{ verification_type: "onboarding", status: "completed" }] });
    }
    if (url.pathname === "/settings/checkout-url")
      return Response.json({ data: { default_url: appOrigin + "/interviews/" } });
    return Response.json(
      url.searchParams.has("after")
        ? page([{ domain: "billing-sandbox.example.test", status: "approved" }], next)
        : page([{ domain: "example.test", status: "approved" }], next, true),
    );
  });
  const results = await checkPaddleLiveReadiness(liveSettings, read);
  expect(results.map(({ ok }) => ok)).toEqual([true, true, true]);
  expect(read).toHaveBeenCalledTimes(4);
  for (const [url, request] of read.mock.calls) {
    expect(new URL(String(url)).origin).toBe(liveOrigin);
    expect(request).toMatchObject({
      method: "GET",
      redirect: "error",
      headers: { Authorization: `Bearer ${liveKey}` },
    });
    expect(request?.body).toBeUndefined();
  }
  expect(JSON.stringify(results)).not.toContain(liveKey);
});

it("keeps live readiness separate from sandbox keys and refuses off-origin pagination", async () => {
  const read = vi.fn<typeof fetch>().mockImplementation(async (input) => {
    const url = new URL(String(input));
    if (url.pathname === "/verifications")
      return Response.json({
        data: [{ verification_type: "onboarding", status: "action_required" }],
      });
    if (url.pathname === "/settings/checkout-url")
      return new Response("confidential provider detail", { status: 403 });
    return Response.json(page([], "https://other.example.test/checkout-domains", true));
  });
  expect(await checkPaddleLiveReadiness(env, read)).toMatchObject([{ ok: false }]);
  expect(
    await checkPaddleLiveReadiness(
      {
        ...env,
        ROLEFOUNDRY_PADDLE_LIVE_READINESS_API_KEY: "pdl_sdbx_apikey_local_readiness_fixture",
      },
      read,
    ),
  ).toMatchObject([{ ok: false }]);
  expect(read).not.toHaveBeenCalled();
  const results = await checkPaddleLiveReadiness(liveSettings, read);
  expect(results.map(({ detail }) => detail)).toEqual([
    expect.stringContaining("live account verification"),
    expect.stringContaining("pagination limit"),
    expect.stringContaining("HTTP 403"),
  ]);
  expect(read).toHaveBeenCalledTimes(3);
  expect(JSON.stringify(results)).not.toContain("confidential provider detail");
});

const plannedOffer = {
  ROLEFOUNDRY_PADDLE_LIVE_READINESS_API_KEY: liveKey,
  ROLEFOUNDRY_PADDLE_LIVE_PRICE: "pri_91234567890123456789012345",
  ROLEFOUNDRY_PADDLE_LIVE_CREDITS: "4",
  ROLEFOUNDRY_PADDLE_LIVE_CURRENCY: "USD",
  ROLEFOUNDRY_PADDLE_LIVE_SUBTOTAL: "1600",
};
const plannedPrice = {
  ...price,
  id: plannedOffer.ROLEFOUNDRY_PADDLE_LIVE_PRICE,
  unit_price: { amount: "1600", currency_code: "USD" },
};

it("verifies the exact live bundle before checkout is configured using only a GET and the read-only key", async () => {
  const read = vi.fn<typeof fetch>().mockResolvedValue(
    Response.json({
      data: { ...plannedPrice, unit_price_overrides: [{ unit_price: plannedPrice.unit_price }] },
    }),
  );
  const checks = await checkPaddleLiveOffer(plannedOffer, read);
  expect(checks).toMatchObject([{ name: "live one-time bundle", ok: true }]);
  expect(read).toHaveBeenCalledTimes(1);
  expect(read).toHaveBeenCalledWith(
    `${liveOrigin}/prices/${plannedPrice.id}?include=product`,
    expect.objectContaining({
      method: "GET",
      redirect: "error",
      cache: "no-store",
      headers: { Authorization: `Bearer ${liveKey}`, Accept: "application/json" },
    }),
  );
  expect(read.mock.calls[0][1]?.body).toBeUndefined();
  expect(JSON.stringify(checks)).not.toContain(liveKey);
});

it("rejects a mismatched live currency, amount, product or billing rule", async () => {
  const problems = [
    { change: { id: price.id }, detail: "active standard one-time price" },
    {
      change: { product: { id: "pro_91234567890123456789012345", status: "active" } },
      detail: "active standard one-time price",
    },
    {
      change: { product: { id: productId, status: "archived" } },
      detail: "active standard one-time price",
    },
    {
      change: { billing_cycle: { interval: "month", frequency: 1 } },
      detail: "active standard one-time price",
    },
    { change: { quantity: { minimum: 1, maximum: 2 } }, detail: "quantity fixed to one" },
    {
      change: { unit_price: { amount: "1601", currency_code: "USD" } },
      detail: "configured amount and currency",
    },
    {
      change: { unit_price_overrides: [{ unit_price: { amount: "1600", currency_code: "JPY" } }] },
      detail: "configured amount and currency",
    },
  ];
  for (const { change, detail } of problems) {
    const read = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ data: { ...plannedPrice, ...change } }));
    expect(await checkPaddleLiveOffer(plannedOffer, read)).toMatchObject([
      { ok: false, detail: expect.stringContaining(detail) },
    ]);
  }
});

it("refuses invalid live offer settings before making a request and redacts failed provider reads", async () => {
  const read = vi
    .fn<typeof fetch>()
    .mockResolvedValue(new Response("unredacted vendor body", { status: 403 }));
  for (const change of [
    {
      ROLEFOUNDRY_PADDLE_LIVE_READINESS_API_KEY: undefined,
      ROLEFOUNDRY_PADDLE_LIVE_API_KEY: liveKey,
    },
    { ROLEFOUNDRY_PADDLE_LIVE_READINESS_API_KEY: "pdl_sdbx_apikey_fixture_for_tests" },
    { ROLEFOUNDRY_PADDLE_LIVE_PRICE: "https://other.example.test" },
    { ROLEFOUNDRY_PADDLE_LIVE_CREDITS: "21" },
    { ROLEFOUNDRY_PADDLE_LIVE_SUBTOTAL: "0" },
    { ROLEFOUNDRY_PADDLE_LIVE_CURRENCY: "usd" },
  ]) {
    expect(await checkPaddleLiveOffer({ ...plannedOffer, ...change }, read)).toMatchObject([
      { name: "live offer configuration", ok: false },
    ]);
  }
  expect(read).not.toHaveBeenCalled();
  const denied = await checkPaddleLiveOffer(plannedOffer, read);
  expect(denied).toMatchObject([{ ok: false, detail: expect.stringContaining("HTTP 403") }]);
  expect(JSON.stringify(denied)).not.toMatch(/unredacted vendor body|local_readiness_fixture/);
});

it("reports every live launch check while purchases are paused without using runtime credentials", async () => {
  const runtimeKey = "pdl_live_apikey_local_checkout_fixture";
  const clientToken = "live_0123456789example";
  const read = vi.fn<typeof fetch>().mockImplementation(async (input, request) => {
    const url = new URL(String(input));
    if (url.origin === appOrigin) {
      return new Response(null, {
        status: 200,
        headers: request?.method === "OPTIONS" ? { allow: "POST, OPTIONS" } : undefined,
      });
    }
    switch (url.pathname) {
      case "/verifications":
        return Response.json({ data: [{ verification_type: "onboarding", status: "completed" }] });
      case "/checkout-domains":
        return Response.json(page([{ domain: new URL(appOrigin).hostname, status: "approved" }]));
      case "/settings/checkout-url":
        return Response.json({ data: { default_url: appOrigin + "/interviews/" } });
      case `/prices/${plannedPrice.id}`:
        return Response.json({ data: plannedPrice });
      case "/notification-settings":
        return Response.json(page([liveDestination]));
      default:
        throw new Error("Unexpected request");
    }
  });
  const results = await checkPaddleLiveLaunch(
    {
      ...liveWebhookSettings,
      ...plannedOffer,
      ROLEFOUNDRY_INTERVIEW_CREDIT_LIVE_ENABLED: "false",
      ROLEFOUNDRY_PADDLE_LIVE_API_KEY: runtimeKey,
      ROLEFOUNDRY_PADDLE_LIVE_CLIENT_TOKEN: clientToken,
      ROLEFOUNDRY_PADDLE_LIVE_MERCHANT: "local-fixture",
    },
    read,
  );
  expect(results.map(({ ok }) => ok)).toEqual(Array(8).fill(true));
  expect(read).toHaveBeenCalledTimes(7);
  for (const [input, request] of read.mock.calls) {
    if (new URL(String(input)).origin === appOrigin) {
      expect(request).toMatchObject({ credentials: "omit" });
      expect(request?.headers).toBeUndefined();
    } else {
      expect(new URL(String(input)).origin).toBe(liveOrigin);
      expect(request).toMatchObject({
        method: "GET",
        redirect: "error",
        headers: { Authorization: `Bearer ${liveKey}` },
      });
    }
    expect(request?.body).toBeUndefined();
  }
  for (const secret of [runtimeKey, clientToken, liveKey, liveWebhookSecret])
    expect(JSON.stringify(results)).not.toContain(secret);
});

it("still probes the public deployment when merchant configuration is missing", async () => {
  const read = vi
    .fn<typeof fetch>()
    .mockImplementation(
      async () => new Response(null, { status: 200, headers: { allow: "POST, OPTIONS" } }),
    );
  const results = await checkPaddleLiveLaunch({ ROLEFOUNDRY_APP_ORIGIN: appOrigin }, read);
  expect(results.map(({ name, ok }) => [name, ok])).toEqual([
    ["public interview page", true],
    ["public webhook path", true],
    ["live readiness settings", false],
    ["live offer configuration", false],
    ["live webhook configuration", false],
    ["live runtime settings in this shell", false],
  ]);
  expect(
    read.mock.calls.map(([input, request]) => [new URL(String(input)).origin, request?.method]),
  ).toEqual([
    [appOrigin, "HEAD"],
    [appOrigin, "OPTIONS"],
  ]);
});
