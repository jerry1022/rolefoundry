import { expect, it, vi } from "vitest";
import { checkPaddleSandbox } from "../../scripts/lib/paddle-sandbox-preflight";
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
const price = {
  id: fixture.ROLEFOUNDRY_PADDLE_SANDBOX_PRICE,
  type: "standard",
  status: "active",
  billing_cycle: null,
  trial_period: null,
  unit_price: { amount: fixture.ROLEFOUNDRY_PADDLE_SANDBOX_SUBTOTAL, currency_code: "USD" },
  unit_price_overrides: [],
  quantity: { minimum: 1, maximum: 1 },
  product: { status: "active" },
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
