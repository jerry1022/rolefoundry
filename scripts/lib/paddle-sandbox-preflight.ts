import { z } from "zod";
import { paddleSandboxConfig } from "../../src/modules/interview/adapters/paddle-sandbox";
import { paddleSandboxToken } from "../../src/modules/interview/credit-checkout";

const sandboxOrigin = "https://sandbox-api.paddle.com";
const webhookPath = "/api/v1/interviews/paddle-webhook/";
const webhookEvents = ["transaction.completed", "adjustment.created", "adjustment.updated"];
const minorPrice = z.object({ amount: z.string().regex(/^\d{1,9}$/), currency_code: z.string() });
const catalogPrice = z.object({
  id: z.string(),
  type: z.literal("standard"),
  status: z.literal("active"),
  billing_cycle: z.null(),
  trial_period: z.null(),
  unit_price: minorPrice,
  unit_price_overrides: z.array(z.object({ unit_price: minorPrice })),
  quantity: z.object({ minimum: z.literal(1), maximum: z.literal(1) }),
  product: z.object({ status: z.literal("active") }),
});
const checkoutUrl = z.object({ default_url: z.httpUrl() });
const destinationPage = z.object({
  data: z.array(
    z.object({
      destination: z.string(),
      type: z.string(),
      active: z.boolean(),
      api_version: z.number(),
      traffic_source: z.string(),
      include_sensitive_fields: z.boolean(),
      subscribed_events: z.array(z.object({ name: z.string() })),
      endpoint_secret_key: z.string().optional(),
    }),
  ),
  meta: z.object({ pagination: z.object({ has_more: z.boolean(), next: z.string() }) }),
});
const responseData = z.object({ data: z.unknown() });

function appOrigin(value?: string) {
  const url = z.httpUrl().safeParse(value);
  if (!url.success) return;
  const parsed = new URL(url.data);
  if (
    parsed.protocol === "https:" &&
    !parsed.username &&
    !parsed.password &&
    parsed.href === parsed.origin + "/"
  )
    return parsed.origin;
}

type Check = { name: string; ok: boolean; detail: string };

export async function checkPaddleSandboxHost(
  configuredOrigin?: string,
  fetcher: typeof fetch = fetch,
): Promise<Check[]> {
  const origin = appOrigin(configuredOrigin);
  if (!origin)
    return [
      { name: "application origin", ok: false, detail: "Provide a bare HTTPS application origin." },
    ];

  async function probe(name: string, path: string, method: "HEAD" | "OPTIONS"): Promise<Check> {
    try {
      const response = await fetcher(origin + path, {
        method,
        redirect: "manual",
        signal: AbortSignal.timeout(5000),
        cache: "no-store",
        credentials: "omit",
      });
      if (!response.ok) {
        return {
          name,
          ok: false,
          detail: `Public request returned HTTP ${response.status}. Check deployment protection, redirects and availability.`,
        };
      }
      if (method === "OPTIONS") {
        const allowed = response.headers
          .get("allow")
          ?.split(",")
          .map((value) => value.trim().toUpperCase());
        if (!allowed?.includes("POST"))
          return { name, ok: false, detail: "The public webhook path does not advertise POST." };
      }
      return { name, ok: true, detail: "Reachable without credentials or redirects." };
    } catch {
      return { name, ok: false, detail: "The HTTPS application could not be reached." };
    }
  }

  return Promise.all([
    probe("public interview page", "/interviews/", "HEAD"),
    probe("public webhook path", webhookPath, "OPTIONS"),
  ]);
}

export async function checkPaddleSandbox(
  env: Readonly<Record<string, string | undefined>>,
  fetcher: typeof fetch = fetch,
): Promise<Check[]> {
  const config = paddleSandboxConfig(env);
  const token = paddleSandboxToken.safeParse(env.ROLEFOUNDRY_PADDLE_SANDBOX_CLIENT_TOKEN);
  const origin = appOrigin(env.ROLEFOUNDRY_APP_ORIGIN);
  if (!config || !token.success || !origin) {
    return [
      {
        name: "deployment settings",
        ok: false,
        detail:
          "Provide the sandbox checkout settings, a sandbox client token, and an HTTPS application origin.",
      },
    ];
  }

  const credential = env.ROLEFOUNDRY_PADDLE_SANDBOX_PREFLIGHT_API_KEY || config.apiKey;
  async function read(path: string) {
    const response = await fetcher(sandboxOrigin + path, {
      method: "GET",
      headers: { Authorization: `Bearer ${credential}`, Accept: "application/json" },
      signal: AbortSignal.timeout(5000),
      redirect: "error",
      cache: "no-store",
    });
    if (!response.ok) throw new ReadFailure(response.status);
    return response.json() as Promise<unknown>;
  }

  async function check(name: string, verify: () => Promise<string | undefined>): Promise<Check> {
    try {
      const result = await verify();
      return { name, ok: !result, detail: result ?? "Matches the sandbox deployment settings." };
    } catch (error) {
      return {
        name,
        ok: false,
        detail:
          error instanceof ReadFailure
            ? `Paddle returned HTTP ${error.status}. Check the sandbox API key and its read permissions.`
            : "Paddle could not be reached or returned an unexpected response.",
      };
    }
  }

  const endpoint = origin + webhookPath;
  return Promise.all([
    check("one-time bundle", async () => {
      const { data } = responseData.parse(await read(`/prices/${config.price}?include=product`));
      const price = catalogPrice.safeParse(data).data;
      if (!price || price.id !== config.price) {
        return "Use an active standard one-time price for an active product, with quantity fixed to one.";
      }
      const amounts = [
        price.unit_price,
        ...price.unit_price_overrides.map((item) => item.unit_price),
      ];
      if (
        amounts.some(
          (item) =>
            Number(item.amount) !== config.subtotal || item.currency_code !== config.currency,
        )
      )
        return "Base and country-specific prices must all match the configured amount and currency.";
    }),
    check("default payment link", async () => {
      const { data } = responseData.parse(await read("/settings/checkout-url"));
      const parsed = checkoutUrl.safeParse(data);
      if (!parsed.success) return "Set the default payment link to the sandbox application.";
      const url = new URL(parsed.data.default_url);
      if (url.origin !== origin || url.username || url.password)
        return "The default payment link must use the sandbox application origin.";
    }),
    check("purchase and refund notifications", async () => {
      const visited = new Set<string>();
      let path = "/notification-settings?per_page=200";
      while (!visited.has(path) && visited.size < 10) {
        visited.add(path);
        const {
          data,
          meta: { pagination },
        } = destinationPage.parse(await read(path));
        const matches = data.some(
          (item) =>
            item.type === "url" &&
            item.destination === endpoint &&
            item.active &&
            item.api_version === 1 &&
            ["all", "platform"].includes(item.traffic_source) &&
            !item.include_sensitive_fields &&
            item.endpoint_secret_key === config.webhookSecret &&
            webhookEvents.every((event) =>
              item.subscribed_events.some(({ name }) => name === event),
            ),
        );
        if (matches) return;
        if (!pagination.has_more)
          return "Configure one active platform webhook with the exact endpoint, matching secret, purchase and both adjustment events.";
        const next = new URL(pagination.next);
        if (
          next.origin !== sandboxOrigin ||
          next.pathname !== "/notification-settings" ||
          next.username ||
          next.password
        )
          break;
        path = next.pathname + next.search;
      }
      return "The webhook list could not be verified within the pagination limit.";
    }),
  ]);
}

class ReadFailure extends Error {
  constructor(readonly status: number) {
    super("Paddle sandbox read failed.");
  }
}
