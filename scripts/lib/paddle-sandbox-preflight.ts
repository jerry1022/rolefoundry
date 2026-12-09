import { z } from "zod";
import {
  paddleLiveConfig,
  paddleLiveOfferConfig,
  paddleSandboxConfig,
} from "../../src/modules/interview/adapters/paddle-credit-provider";
import { paddleLiveToken, paddleSandboxToken } from "../../src/modules/interview/credit-checkout";

const sandboxOrigin = "https://sandbox-api.paddle.com";
const liveOrigin = "https://api.paddle.com";
const webhookPath = "/api/v1/interviews/paddle-webhook/";
const webhookEvents = ["transaction.completed", "adjustment.created", "adjustment.updated"];
const minorPrice = z.object({ amount: z.string().regex(/^\d{1,9}$/), currency_code: z.string() });
const productId = z.string().regex(/^pro_[a-z0-9]{26}$/);
const catalogPrice = z.object({
  id: z.string(),
  product_id: productId,
  type: z.literal("standard"),
  status: z.literal("active"),
  billing_cycle: z.null(),
  trial_period: z.null(),
  unit_price: minorPrice,
  unit_price_overrides: z.array(z.object({ unit_price: minorPrice })),
  quantity: z.object({ minimum: z.literal(1), maximum: z.literal(1) }),
  product: z.object({ id: productId, status: z.literal("active") }),
});
const checkoutUrl = z.object({ default_url: z.httpUrl() });
const pagination = z.object({ has_more: z.boolean(), next: z.string() });
const liveDomainPage = z.object({
  data: z.array(z.object({ domain: z.string(), status: z.string() })),
  meta: z.object({ pagination }),
});
const onboarding = z.object({
  data: z
    .array(z.object({ verification_type: z.literal("onboarding"), status: z.string() }))
    .max(1),
});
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
  meta: z.object({ pagination }),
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
type PaddleOrigin = typeof sandboxOrigin | typeof liveOrigin;

function paddleReader(origin: PaddleOrigin, credential: string, fetcher: typeof fetch) {
  return async (path: string) => {
    const response = await fetcher(origin + path, {
      method: "GET",
      headers: { Authorization: `Bearer ${credential}`, Accept: "application/json" },
      signal: AbortSignal.timeout(5000),
      redirect: "error",
      cache: "no-store",
    });
    if (!response.ok) throw new ReadFailure(response.status);
    return response.json() as Promise<unknown>;
  };
}

async function check(
  name: string,
  environment: "sandbox" | "live",
  verify: () => Promise<string | undefined>,
): Promise<Check> {
  try {
    const failure = await verify();
    return {
      name,
      ok: !failure,
      detail: failure ?? `Matches the ${environment} deployment settings.`,
    };
  } catch (error) {
    return {
      name,
      ok: false,
      detail:
        error instanceof ReadFailure
          ? `Paddle returned HTTP ${error.status}. Check the ${environment} API key and its read permissions.`
          : "Paddle could not be reached or returned an unexpected response.",
    };
  }
}

function nextPage(value: string, origin: PaddleOrigin, path: string) {
  const url = new URL(value);
  if (url.origin === origin && url.pathname === path && !url.username && !url.password)
    return url.pathname + url.search;
}

async function checkoutLinkMatches(read: ReturnType<typeof paddleReader>, origin: string) {
  const { data } = responseData.parse(await read("/settings/checkout-url"));
  const parsed = checkoutUrl.safeParse(data);
  if (!parsed.success) return false;
  const url = new URL(parsed.data.default_url);
  return url.origin === origin && !url.username && !url.password;
}

export async function checkPaddleHost(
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
  if (credential.startsWith("pdl_live_")) {
    return [
      {
        name: "sandbox diagnostic key",
        ok: false,
        detail: "Use a sandbox API key for sandbox diagnostics.",
      },
    ];
  }

  const read = paddleReader(sandboxOrigin, credential, fetcher);

  return Promise.all([
    check("one-time bundle", "sandbox", () => verifyBundle(read, config)),
    check("default payment link", "sandbox", async () => {
      if (!(await checkoutLinkMatches(read, origin)))
        return "The default payment link must use the sandbox application origin.";
    }),
    check("purchase and refund notifications", "sandbox", () =>
      verifyWebhookDestination(read, sandboxOrigin, origin + webhookPath, config.webhookSecret),
    ),
  ]);
}

async function verifyWebhookDestination(
  read: ReturnType<typeof paddleReader>,
  provider: PaddleOrigin,
  endpoint: string,
  secret: string,
) {
  const visited = new Set<string>();
  const listPath = "/notification-settings";
  let path = listPath + "?per_page=200";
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
        item.endpoint_secret_key === secret &&
        webhookEvents.every((event) => item.subscribed_events.some(({ name }) => name === event)),
    );
    if (matches) return;
    if (!pagination.has_more)
      return "Configure one active platform webhook with the exact endpoint, matching secret, purchase and both adjustment events.";
    const next = nextPage(pagination.next, provider, listPath);
    if (!next) break;
    path = next;
  }
  return "The webhook list could not be verified within the pagination limit.";
}

async function verifyBundle(
  read: ReturnType<typeof paddleReader>,
  offer: { price: string; subtotal: number; currency: string },
) {
  const { data } = responseData.parse(await read(`/prices/${offer.price}?include=product`));
  const price = catalogPrice.safeParse(data).data;
  if (!price || price.id !== offer.price || price.product.id !== price.product_id) {
    return "Use an active standard one-time price for an active product, with quantity fixed to one.";
  }
  const amounts = [
    price.unit_price,
    ...price.unit_price_overrides.map(({ unit_price }) => unit_price),
  ];
  if (
    amounts.some(
      ({ amount, currency_code }) =>
        Number(amount) !== offer.subtotal || currency_code !== offer.currency,
    )
  ) {
    return "Base and country-specific prices must all match the configured amount and currency.";
  }
}

function liveReadinessKey(env: Readonly<Record<string, string | undefined>>) {
  const key = env.ROLEFOUNDRY_PADDLE_LIVE_READINESS_API_KEY;
  return key && /^pdl_live_apikey_[A-Za-z0-9_-]{16,280}$/.test(key) ? key : undefined;
}

export async function checkPaddleLiveOffer(
  env: Readonly<Record<string, string | undefined>>,
  fetcher: typeof fetch = fetch,
): Promise<Check[]> {
  const offer = paddleLiveOfferConfig(env);
  const credential = liveReadinessKey(env);
  if (!offer || !credential) {
    return [
      {
        name: "live offer configuration",
        ok: false,
        detail:
          "Provide the live price, credits, currency, subtotal and a live read-only key in ROLEFOUNDRY_PADDLE_LIVE_READINESS_API_KEY.",
      },
    ];
  }
  const read = paddleReader(liveOrigin, credential, fetcher);
  return [await check("live one-time bundle", "live", () => verifyBundle(read, offer))];
}

export async function checkPaddleLiveWebhook(
  env: Readonly<Record<string, string | undefined>>,
  fetcher: typeof fetch = fetch,
): Promise<Check[]> {
  const origin = appOrigin(env.ROLEFOUNDRY_APP_ORIGIN);
  const credential = liveReadinessKey(env);
  const secret = env.ROLEFOUNDRY_PADDLE_LIVE_WEBHOOK_SECRET;
  if (!origin || !credential || !secret || secret.length < 16 || secret.length > 300) {
    return [
      {
        name: "live webhook configuration",
        ok: false,
        detail:
          "Provide the live webhook secret, the live read-only readiness key, and a bare HTTPS application origin.",
      },
    ];
  }
  const read = paddleReader(liveOrigin, credential, fetcher);
  return [
    await check("live purchase and refund notifications", "live", () =>
      verifyWebhookDestination(read, liveOrigin, origin + webhookPath, secret),
    ),
  ];
}

export async function checkPaddleLiveReadiness(
  env: Readonly<Record<string, string | undefined>>,
  fetcher: typeof fetch = fetch,
): Promise<Check[]> {
  const origin = appOrigin(env.ROLEFOUNDRY_APP_ORIGIN);
  const credential = liveReadinessKey(env);
  if (!origin || !credential) {
    return [
      {
        name: "live readiness settings",
        ok: false,
        detail:
          "Provide a live Paddle API key in ROLEFOUNDRY_PADDLE_LIVE_READINESS_API_KEY and a bare HTTPS application origin.",
      },
    ];
  }
  const hostname = new URL(origin).hostname;
  const read = paddleReader(liveOrigin, credential, fetcher);
  return Promise.all([
    check("live account onboarding", "live", async () => {
      const { data } = onboarding.parse(await read("/verifications?verification_type=onboarding"));
      if (data[0]?.status !== "completed") return "Complete live account verification in Paddle.";
    }),
    check("approved live checkout domain", "live", async () => {
      const query = new URLSearchParams({ domain: hostname, status: "approved", per_page: "200" });
      const seen = new Set<string>();
      let path = `/checkout-domains?${query}`;
      while (!seen.has(path) && seen.size < 10) {
        seen.add(path);
        const { data, meta } = liveDomainPage.parse(await read(path));
        if (
          data.some(
            ({ domain, status }) => status === "approved" && domain.toLowerCase() === hostname,
          )
        )
          return;
        if (!meta.pagination.has_more)
          return "The exact application hostname is missing from approved live checkout domains.";
        const next = nextPage(meta.pagination.next, liveOrigin, "/checkout-domains");
        if (!next) break;
        path = next;
      }
      return "The live checkout domain list could not be verified within the pagination limit.";
    }),
    check("live default payment link", "live", async () => {
      if (!(await checkoutLinkMatches(read, origin)))
        return "The default payment link must use the live application origin.";
    }),
  ]);
}

export async function checkPaddleLiveLaunch(
  env: Readonly<Record<string, string | undefined>>,
  fetcher: typeof fetch = fetch,
): Promise<Check[]> {
  const runtime = paddleLiveConfig({ ...env, ROLEFOUNDRY_INTERVIEW_CREDIT_MODE: "live" });
  const clientToken = paddleLiveToken.safeParse(env.ROLEFOUNDRY_PADDLE_LIVE_CLIENT_TOKEN);
  const runtimeConfigured = Boolean(runtime && clientToken.success);
  const results = await Promise.all([
    checkPaddleHost(env.ROLEFOUNDRY_APP_ORIGIN, fetcher),
    checkPaddleLiveReadiness(env, fetcher),
    checkPaddleLiveOffer(env, fetcher),
    checkPaddleLiveWebhook(env, fetcher),
  ]);
  return [
    ...results.flat(),
    {
      name: "live runtime settings in this shell",
      ok: runtimeConfigured,
      detail: runtimeConfigured
        ? "Live runtime values have the expected format. The purchase flag is separate."
        : "Provide the live runtime API key, client token, webhook secret, merchant and offer settings.",
    },
  ];
}

class ReadFailure extends Error {
  constructor(readonly status: number) {
    super("Paddle read failed.");
  }
}
