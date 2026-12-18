import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { offlineReportFixture } from "../support/offline-report";

test.skip(
  process.env.ROLEFOUNDRY_IDENTITY_ENABLED !== "true",
  "The interview wallet needs the connected application shell.",
);

const ownerId = "00000000-0000-4000-8000-0000000000a1";
const anotherOwner = "00000000-0000-4000-8000-0000000000b2";
const transactionId = "txn_01234567890123456789012345";
const token: string = JSON.parse(
  readFileSync(new URL("../support/paddle-sandbox-fixture.json", import.meta.url), "utf8"),
).ROLEFOUNDRY_PADDLE_SANDBOX_CLIENT_TOKEN;
const sdkUrl = "https://cdn.paddle.com/paddle/v2/paddle.js";

test("opens sandbox checkout explicitly and uses only server-confirmed credits", async ({
  page,
}) => {
  const completed = offlineReportFixture();
  const sealed = { ...completed, state: "sealed", report: null };
  const anotherInterview = { ...sealed, id: "00000000-0000-4000-8000-0000000000c3" };
  let available = 0;
  let confirmation = "pending";
  let walletReads = 0;
  let scriptLoads = 0;
  let rejectInitialCheckout = true;
  let rejectFirstCreditReport = true;
  let activeTransaction = transactionId;
  let offer = { credits: 3, currency: "USD", subtotalMinor: 1200 };
  const checkouts: { key: string | undefined; owner: unknown }[] = [];
  const confirmations: string[] = [];
  const reconciliations: unknown[] = [];
  const reports: unknown[] = [];
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route(sdkUrl, (route) => {
    scriptLoads++;
    return route.fulfill({
      contentType: "application/javascript",
      body: `window.Paddle = {
        Environment: { set(env) { document.body.dataset.paddleEnv = env; } },
        Initialize({ token, eventCallback }) {
          document.body.dataset.paddleToken = token;
          addEventListener("mock-paddle", (event) => eventCallback(event.detail));
        },
        Checkout: {
          open(input) {
            const data = document.body.dataset;
            data.paddleOpens = String(Number(data.paddleOpens || 0) + 1);
            data.paddleCheckout = JSON.stringify(input);
          },
          close() { delete document.body.dataset.paddleCheckout; }
        }
      };`,
    });
  });
  await page.route("**/api/v1/interviews**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace(/\/$/, "");
    if (path.endsWith("/credit-wallet")) {
      walletReads++;
      const confirmationTarget = url.searchParams.get("transactionId");
      if (confirmationTarget) confirmations.push(confirmationTarget);
      return route.fulfill({
        json: {
          data: {
            mode: "sandbox",
            ownerId,
            available,
            ...(confirmationTarget === activeTransaction && { confirmation }),
            clientToken: token,
            offer,
          },
        },
      });
    }
    if (path.endsWith("/credit-reconcile")) {
      reconciliations.push(route.request().postDataJSON());
      expect(route.request().method()).toBe("POST");
      confirmation = "confirmed";
      available = 9;
      return route.fulfill({ json: { data: { mode: "sandbox", ownerId, confirmation } } });
    }
    if (path.endsWith("/credit-checkout")) {
      const body = route.request().postDataJSON();
      checkouts.push({
        key: route.request().headers()["idempotency-key"],
        owner: body,
      });
      if (body.expectedOffer?.subtotalMinor !== offer.subtotalMinor) {
        return route.fulfill({
          status: 409,
          json: { error: { code: "RF_CONFLICT", message: "The credit offer changed." } },
        });
      }
      if (rejectInitialCheckout) {
        rejectInitialCheckout = false;
        return route.fulfill({
          status: 503,
          json: { error: { code: "RF_UNAVAILABLE", message: "Temporarily unavailable" } },
        });
      }
      return route.fulfill({
        json: { data: { mode: "sandbox", ownerId, transactionId: activeTransaction } },
      });
    }
    if (path.endsWith("/report")) {
      const input = route.request().postDataJSON();
      reports.push(input);
      if (!input.usePurchasedCredit || rejectFirstCreditReport) {
        if (input.usePurchasedCredit) {
          rejectFirstCreditReport = false;
          available = 0;
        }
        return route.fulfill({
          status: 429,
          json: {
            error: {
              code: "RF_QUOTA_EXCEEDED",
              message: "The weekly analysis limit has been reached.",
            },
          },
        });
      }
      return route.fulfill({ json: { data: completed } });
    }
    return route.fulfill({
      json: {
        data: path.endsWith("/interviews")
          ? {
              ownerId,
              sessions: [sealed, anotherInterview],
              recipients: ["Fixture provider"],
              reportEnabled: true,
              creditCheckoutEnabled: true,
            }
          : sealed,
      },
    });
  });

  const emit = (name: string, id = transactionId) =>
    page.evaluate(
      ({ name, id }) =>
        dispatchEvent(
          new CustomEvent("mock-paddle", { detail: { name, data: { transaction_id: id } } }),
        ),
      { name, id },
    );

  await page.goto(`/interviews/?session=${sealed.id}`);
  const wallet = page.getByRole("region", { name: "Sandbox report credits" });
  const checkout = wallet.getByRole("button", { name: "Open test checkout" });
  const paid = wallet.getByRole("button", { name: "Generate with credit backup" });
  const free = page.getByRole("button", { name: "Generate feedback", exact: true });
  await expect(wallet.getByText("Available credits: 0")).toBeVisible();
  await expect(wallet.getByText("3 credits for $12.00 before any added tax")).toBeVisible();
  await expect(paid).toHaveCount(0);
  expect(scriptLoads).toBe(0);

  await free.click();
  const quotaMessage = page.getByText(
    "Your weekly interview allowance has been used. Your answers are saved.",
  );
  await expect(quotaMessage).toBeVisible();
  await expect(page.getByText("If you have a test credit", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: /Open interview warm-up/ })).toHaveAttribute(
    "href",
    "/warmup/",
  );
  await expect(free).toBeEnabled();
  expect(reports).toEqual([{}]);
  expect(checkouts).toHaveLength(0);
  expect(scriptLoads).toBe(0);

  await checkout.click();
  await expect(wallet.getByText("Test checkout could not open. Try again.")).toBeVisible();
  expect(scriptLoads).toBe(0);
  await page.reload();
  await expect(checkout).toBeEnabled();
  expect(checkouts).toHaveLength(1);
  await checkout.click();
  const browser = page.locator("body");
  await expect(browser).toHaveAttribute("data-paddle-env", "sandbox");
  await expect(browser).toHaveAttribute("data-paddle-token", token);
  await expect(browser).toHaveAttribute(
    "data-paddle-checkout",
    JSON.stringify({
      transactionId,
      settings: { displayMode: "overlay", showAddDiscounts: false },
    }),
  );
  expect(checkouts[0].owner).toEqual({ expectedOwnerId: ownerId, expectedOffer: offer });
  expect(checkouts[0].key).toMatch(/^[0-9a-f-]{36}$/);
  expect(scriptLoads).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await emit("checkout.completed", "txn_11234567890123456789012345");
  await expect(wallet.getByText("Paddle finished checkout.", { exact: false })).toHaveCount(0);
  await emit("checkout.closed");
  await expect(checkout).toBeEnabled();
  const readsBeforeReopen = confirmations.length;
  await page.reload();
  await expect(checkout).toBeEnabled();
  await expect.poll(() => confirmations.length).toBeGreaterThan(readsBeforeReopen);
  await expect(wallet.getByText("Paddle finished checkout.", { exact: false })).toHaveCount(0);
  expect(scriptLoads).toBe(1);
  await checkout.click();
  await expect.poll(() => checkouts.length).toBe(3);
  expect(checkouts.map((attempt) => attempt.key)).toEqual(
    Array.from({ length: 3 }, () => checkouts[0].key),
  );
  await expect(browser).toHaveAttribute("data-paddle-opens", "1");
  const beforeCompletion = walletReads;
  await emit("checkout.completed");
  await expect(wallet.getByText("Paddle finished checkout.", { exact: false })).toBeVisible();
  await expect.poll(() => walletReads).toBeGreaterThan(beforeCompletion);
  await expect(wallet.getByText("Available credits: 0")).toBeVisible();
  await expect(paid).toHaveCount(0);

  // A balance change elsewhere cannot confirm this checkout.
  available = 1;
  await emit("checkout.closed");
  await expect(wallet.getByText("Available credits: 1")).toBeVisible();
  await expect(checkout).toBeDisabled();
  await expect(wallet.getByText("Your test purchase is confirmed.")).toHaveCount(0);
  const confirmedBeforeReload = confirmations.length;
  await page.goto(`/interviews/?session=${anotherInterview.id}`);
  const returnToOriginal = page.getByRole("button", {
    name: "Return to the interview from test checkout",
  });
  await expect(returnToOriginal).toBeVisible();
  await returnToOriginal.click();
  await expect(page).toHaveURL(new RegExp(`/interviews/\\?session=${sealed.id}$`));
  await expect(page.getByRole("heading", { name: "Your transcript is ready" })).toBeFocused();
  await expect(returnToOriginal).toHaveCount(0);
  await expect(wallet.getByText("Paddle finished checkout.", { exact: false })).toBeVisible();
  await expect(checkout).toBeDisabled();
  await expect.poll(() => confirmations.length).toBeGreaterThan(confirmedBeforeReload);
  expect(new Set(confirmations)).toEqual(new Set([transactionId]));
  expect(checkouts).toHaveLength(3);
  expect(scriptLoads).toBe(2);
  confirmation = "confirmed";
  available = 3;
  await expect(wallet.getByText("Available credits: 3")).toBeVisible();
  await expect(wallet.getByText("Your test purchase is confirmed.")).toBeVisible();
  await expect(checkout).toBeEnabled();
  const confirmedBeforeSecondReload = confirmations.length;
  await page.reload();
  await expect(checkout).toBeEnabled();
  await expect(wallet.getByText("Available credits: 3")).toBeVisible();
  await expect(wallet.getByText("Paddle finished checkout.", { exact: false })).toHaveCount(0);
  expect(confirmations).toHaveLength(confirmedBeforeSecondReload);

  // A reload can lose the SDK event after payment. The last opened transaction still lives
  // in the tab, so its exact server receipt is recovered without another checkout request.
  confirmation = "pending";
  activeTransaction = "txn_21234567890123456789012345";
  await checkout.click();
  await expect(browser).toHaveAttribute("data-paddle-checkout", new RegExp(activeTransaction));
  expect(checkouts[3].key).not.toBe(checkouts[0].key);
  const readsBeforeMissingEvent = confirmations.length;
  await page.reload();
  await expect.poll(() => confirmations.length).toBeGreaterThan(readsBeforeMissingEvent);
  await expect(wallet.getByText("Available credits: 3")).toBeVisible();
  confirmation = "confirmed";
  available = 6;
  await expect(wallet.getByText("Your test purchase is confirmed.")).toBeVisible();
  await expect(wallet.getByText("Available credits: 6")).toBeVisible();
  await expect(checkout).toBeEnabled();
  expect(confirmations).toContain(activeTransaction);
  expect(checkouts).toHaveLength(4);

  // The exact receipt also unlocks the same sealed transcript when the SDK never emits close.
  confirmation = "pending";
  activeTransaction = "txn_31234567890123456789012345";
  await checkout.click();
  await expect(browser).toHaveAttribute("data-paddle-checkout", new RegExp(activeTransaction));
  await emit("checkout.completed", activeTransaction);
  await expect(wallet.getByText("Paddle finished checkout.", { exact: false })).toBeVisible();
  await expect(paid).toBeDisabled();
  expect(reconciliations).toEqual([]);
  await wallet.getByRole("button", { name: "Check payment with Paddle" }).click();
  await expect(wallet.getByText("Your test purchase is confirmed.")).toBeVisible();
  expect(reconciliations).toEqual([{ expectedOwnerId: ownerId, transactionId: activeTransaction }]);
  await expect(wallet.getByText("Available credits: 9")).toBeVisible();
  await expect(browser).not.toHaveAttribute("data-paddle-checkout", /.+/);
  await expect(paid).toBeEnabled();
  await expect(checkout).toBeEnabled();
  expect(checkouts).toHaveLength(5);

  offer = { ...offer, subtotalMinor: 1400 };
  confirmation = "pending";
  activeTransaction = "txn_41234567890123456789012345";
  await checkout.click();
  await expect(wallet.getByText("3 credits for $14.00 before any added tax")).toBeVisible();
  await expect(
    wallet.getByText(
      "The credit offer changed. Review the updated bundle before opening checkout again.",
    ),
  ).toBeVisible();
  await expect(browser).not.toHaveAttribute("data-paddle-checkout", /.+/);
  await expect(checkout).toBeEnabled();
  expect(checkouts).toHaveLength(6);
  await checkout.click();
  await expect(browser).toHaveAttribute("data-paddle-checkout", new RegExp(activeTransaction));
  expect(checkouts[6].owner).toEqual({ expectedOwnerId: ownerId, expectedOffer: offer });
  expect(checkouts[6].key).not.toBe(checkouts[5].key);
  await emit("checkout.closed", activeTransaction);
  await expect(paid).toBeEnabled();
  expect(reports).toEqual([{}]);
  await paid.click();
  await expect(
    page.getByText("A test credit was unavailable. Refresh credits before trying again."),
  ).toBeVisible();
  await wallet.getByRole("button", { name: "Refresh credits" }).click();
  await expect(wallet.getByText("Available credits: 0")).toBeVisible();
  await expect(paid).toHaveCount(0);
  expect(checkouts).toHaveLength(7);
  available = 9;
  await wallet.getByRole("button", { name: "Refresh credits" }).click();
  await expect(paid).toBeEnabled();
  await paid.click();
  await expect(page.getByRole("heading", { name: "Your practice report" })).toBeVisible();
  await expect(quotaMessage).toHaveCount(0);
  expect(reports).toEqual([{}, { usePurchasedCredit: true }, { usePurchasedCredit: true }]);
  expect(scriptLoads).toBe(4);
});

test("offers a private reset reminder and free warm-up after the allowance is exhausted", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-12-06T23:58:00Z") });
  const sealed = { ...offlineReportFixture(), state: "sealed", report: null };
  const requests: { path: string; method: string }[] = [];
  await page.route("**/api/v1/interviews**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/\/$/, "");
    requests.push({ path, method: request.method() });
    if (path.endsWith("/report")) {
      return route.fulfill({
        status: 429,
        json: {
          error: {
            code: "RF_QUOTA_EXCEEDED",
            message: "The weekly analysis limit has been reached.",
          },
        },
      });
    }
    return route.fulfill({
      json: {
        data: {
          ownerId,
          sessions: [sealed],
          recipients: ["Fixture provider"],
          reportEnabled: true,
          creditCheckoutEnabled: false,
        },
      },
    });
  });

  await page.goto(`/interviews/?session=${sealed.id}`);
  await page.getByRole("button", { name: "Generate feedback", exact: true }).click();
  const notice = page.getByRole("alert").filter({ hasText: "Your weekly interview allowance" });
  await expect(notice).toContainText("Your answers are saved.");
  await expect(page.getByRole("link", { name: /Open interview warm-up/ })).toHaveAttribute(
    "href",
    "/warmup/",
  );
  await expect(page.getByRole("region", { name: "Sandbox report credits" })).toHaveCount(0);
  const localReset = await page.evaluate(() =>
    new Intl.DateTimeFormat("en", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    }).format(new Date("2026-12-07T00:00:00Z")),
  );
  await expect(page.getByText(`Next weekly reset: ${localReset}`, { exact: true })).toBeVisible();
  const pendingFile = page.waitForEvent("download");
  const reminder = page.getByRole("button", { name: "Download calendar reminder", exact: true });
  await reminder.click();
  const download = await pendingFile;
  expect(download.suggestedFilename()).toBe("rolefoundry-interview-allowance.ics");
  const calendar = readFileSync((await download.path())!, "utf8");
  expect(calendar).toContain("DTSTART:20261207T000000Z");
  expect(calendar).toContain("CLASS:PRIVATE");
  expect(calendar).toContain("BEGIN:VALARM");
  expect(calendar).not.toContain(sealed.id);
  expect(calendar).not.toContain(ownerId);
  expect(calendar).not.toContain(Object.values(sealed.answers)[0]);
  await page.clock.fastForward(3 * 60 * 1000);
  await expect(
    page.getByText("A new allowance week has started. Try generating feedback again."),
  ).toBeVisible();
  await expect(reminder).toHaveCount(0);
  await expect(notice).toHaveCount(0);
  expect(requests.filter(({ method }) => method === "POST")).toEqual([
    { path: `/api/v1/interviews/${sealed.id}/report`, method: "POST" },
  ]);
});

test("does not display a wallet for a different authenticated owner", async ({ page }) => {
  const original = offlineReportFixture();
  const sealed = { ...original, state: "sealed", report: null };
  await page.addInitScript(
    ({ other, transaction, report }) => {
      sessionStorage.setItem(`rolefoundry:sandbox-credit-pending:${other}`, transaction);
      sessionStorage.setItem(`rolefoundry:sandbox-credit-report:${other}`, report);
    },
    { other: anotherOwner, transaction: transactionId, report: sealed.id },
  );
  let walletReads = 0;
  let scriptLoads = 0;
  await page.route(sdkUrl, (route) => {
    scriptLoads++;
    return route.abort();
  });
  await page.route("**/api/v1/interviews**", (route) => {
    const path = new URL(route.request().url()).pathname.replace(/\/$/, "");
    if (path.endsWith("/credit-wallet")) {
      expect(new URL(route.request().url()).searchParams.has("transactionId")).toBe(false);
      walletReads++;
      return route.fulfill({
        json: {
          data: {
            mode: "sandbox",
            ownerId: anotherOwner,
            available: 19,
            clientToken: token,
            offer: { credits: 3, currency: "USD", subtotalMinor: 1200 },
          },
        },
      });
    }
    return route.fulfill({
      json: {
        data: path.endsWith("/interviews")
          ? {
              ownerId,
              sessions: [sealed],
              recipients: [],
              reportEnabled: true,
              creditCheckoutEnabled: true,
            }
          : sealed,
      },
    });
  });
  await page.goto("/interviews/");
  await expect(page.getByRole("heading", { name: "Interview history" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Return to the interview from test checkout" }),
  ).toHaveCount(0);
  await page.goto(`/interviews/?session=${sealed.id}`);
  await expect.poll(() => walletReads).toBeGreaterThan(0);
  await expect(page.getByRole("region", { name: "Sandbox report credits" })).toHaveCount(0);
  await expect(page.getByText("Available credits: 19")).toHaveCount(0);
  const readsAfterDenial = walletReads;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  expect(walletReads).toBe(readsAfterDenial);
  expect(scriptLoads).toBe(0);
});

test("opens purchase history without checkout and refreshes confirmed refunds", async ({
  page,
}) => {
  let refundedAt: string | null = null;
  let responseOwner = ownerId;
  let reads = 0;
  let scriptLoads = 0;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route(sdkUrl, (route) => {
    scriptLoads++;
    return route.abort();
  });
  await page.route("**/api/v1/interviews**", (route) => {
    const path = new URL(route.request().url()).pathname.replace(/\/$/, "");
    if (path.endsWith("/credit-history")) {
      reads++;
      return route.fulfill({
        json: {
          data: {
            mode: "sandbox",
            ownerId: responseOwner,
            orders: [
              {
                credits: 3,
                currency: "JPY",
                subtotalMinor: 1200,
                orderedAt: "2026-12-06T09:00:00Z",
                refundedAt,
              },
            ],
          },
        },
      });
    }
    return route.fulfill({
      json: {
        data: {
          ownerId,
          sessions: [],
          recipients: [],
          reportEnabled: false,
          creditCheckoutEnabled: false,
          creditHistoryEnabled: true,
        },
      },
    });
  });
  await page.goto("/interviews/");
  const history = page.locator("details.interview-credit-history");
  await expect(history.locator("summary")).toHaveText("Sandbox purchase history");
  expect(reads).toBe(0);
  await history.locator("summary").click();
  await expect(history.getByText("Confirmed purchase", { exact: true })).toBeVisible();
  await expect(history.getByText("¥1,200", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open test checkout" })).toHaveCount(0);
  await expect(history.getByText("Refund date", { exact: true })).toHaveCount(0);
  refundedAt = "2026-12-07T10:00:00Z";
  const refresh = history.getByRole("button", { name: "Refresh purchase history" });
  await refresh.click();
  await expect(history.getByText("Fully refunded", { exact: true })).toBeVisible();
  await expect(history.locator(`time[datetime="${refundedAt}"]`)).toBeVisible();

  responseOwner = anotherOwner;
  await refresh.click();
  await expect(history.getByRole("status")).toHaveText(
    "Purchase history is temporarily unavailable.",
  );
  await expect(history.getByText("¥1,200", { exact: true })).toHaveCount(0);
  expect(scriptLoads).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("live checkout isolates sandbox attempts and preserves existing credits when paused", async ({
  page,
}) => {
  const completed = offlineReportFixture();
  const sealed = { ...completed, state: "sealed", report: null };
  const liveToken = "live_000000000000000000000001";
  const offer = { credits: 4, currency: "USD", subtotalMinor: 1600 };
  const sandboxKey = `rolefoundry:sandbox-credit-pending:${ownerId}`;
  const sandboxTransaction = "txn_81234567890123456789012345";
  let purchasesPaused = false;
  let scriptLoads = 0;
  let checkoutCalls = 0;
  let reportCalls = 0;
  await page.addInitScript(({ key, transaction }) => sessionStorage.setItem(key, transaction), {
    key: sandboxKey,
    transaction: sandboxTransaction,
  });
  await page.route(sdkUrl, (route) => {
    scriptLoads++;
    return route.fulfill({
      contentType: "application/javascript",
      body: `window.Paddle = {
        Environment: { set() { document.body.dataset.sandboxSelected = "true"; } },
        Initialize({ token }) { document.body.dataset.paddleToken = token; },
        Checkout: {
          open({ transactionId }) { document.body.dataset.transactionId = transactionId; },
          close() {}
        }
      };`,
    });
  });
  await page.route("**/api/v1/interviews**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace(/\/$/, "");
    if (path.endsWith("/credit-wallet")) {
      expect(url.searchParams.get("transactionId")).not.toBe(sandboxTransaction);
      return route.fulfill({
        json: {
          data: {
            mode: "live",
            ownerId,
            available: 4,
            ...(purchasesPaused ? { checkoutPaused: true } : { clientToken: liveToken, offer }),
          },
        },
      });
    }
    if (path.endsWith("/credit-checkout")) {
      checkoutCalls++;
      expect(route.request().postDataJSON()).toEqual({
        expectedOwnerId: ownerId,
        expectedMode: "live",
        expectedOffer: offer,
      });
      return route.fulfill({ json: { data: { mode: "live", ownerId, transactionId } } });
    }
    if (path.endsWith("/report")) {
      reportCalls++;
      expect(route.request().postDataJSON()).toEqual({
        usePurchasedCredit: true,
        expectedCreditMode: "live",
      });
      return route.fulfill({ json: { data: completed } });
    }
    return route.fulfill({
      json: {
        data: path.endsWith("/interviews")
          ? {
              ownerId,
              sessions: [sealed],
              reportEnabled: true,
              recipients: ["Fixture provider"],
              creditCheckoutEnabled: !purchasesPaused,
              creditCheckoutMode: purchasesPaused ? undefined : "live",
              creditWalletMode: "live",
            }
          : sealed,
      },
    });
  });
  await page.goto(`/interviews/?session=${sealed.id}`);
  const wallet = page.getByRole("region", { name: "Report credits", exact: true });
  await expect(wallet.getByText("Available credits: 4")).toBeVisible();
  expect(scriptLoads).toBe(0);
  expect(checkoutCalls).toBe(0);
  await wallet.getByRole("button", { name: "Open checkout", exact: true }).click();
  await expect(page.locator("body")).toHaveAttribute("data-transaction-id", transactionId);
  await expect(page.locator("body")).toHaveAttribute("data-paddle-token", liveToken);
  expect(await page.locator("body").getAttribute("data-sandbox-selected")).toBeNull();
  expect(await page.evaluate((key) => sessionStorage.getItem(key), sandboxKey)).toBe(
    sandboxTransaction,
  );
  expect(
    await page.evaluate(
      (owner) => sessionStorage.getItem(`rolefoundry:live-credit-report:${owner}`),
      ownerId,
    ),
  ).toBe(sealed.id);
  purchasesPaused = true;
  await page.reload();
  await expect(
    wallet.getByText("You can use your existing credits while purchases are paused."),
  ).toBeVisible();
  await expect(wallet.getByRole("button", { name: "Open checkout", exact: true })).toHaveCount(0);
  await expect(wallet.getByText("Available credits: 4")).toBeVisible();
  expect(scriptLoads).toBe(1);
  await wallet.getByRole("button", { name: "Generate with credit backup" }).click();
  await expect.poll(() => reportCalls).toBe(1);
  expect(checkoutCalls).toBe(1);
});

test("previews extra report packs on demand without loading checkout or accepting a stale wallet", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 844 });
  let walletReads = 0;
  let mode: "live" | "sandbox" = "live";
  let paused = false;
  const monday = new Date();
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  monday.setUTCHours(0, 0, 0, 0);
  const allowance = {
    feature: "interview",
    limit: 6,
    reserved: 1,
    consumed: 3,
    periodStart: monday.toISOString(),
  };
  let owner = ownerId;
  const unexpected: string[] = [];
  await page.route(sdkUrl, (route) => {
    unexpected.push("sdk");
    return route.abort();
  });
  await page.route("**/api/v1/interviews**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/\/$/, "");
    if (
      request.method() !== "GET" ||
      !["/api/v1/interviews", "/api/v1/interviews/report-budget"].includes(path)
    ) {
      unexpected.push(request.method() + " " + path);
      return route.abort();
    }
    if (path.endsWith("/report-budget")) {
      walletReads++;
      return route.fulfill({
        json: {
          data: {
            ownerId: owner,
            allowance,
            funding: {
              mode,
              available: 2,
              ...(!paused && { offer: { credits: 4, currency: "USD", subtotalMinor: 1600 } }),
            },
          },
        },
      });
    }
    return route.fulfill({
      json: {
        data: {
          ownerId,
          sessions: [],
          reportEnabled: true,
          creditWalletMode: "live",
          recipients: ["Fixture provider"],
        },
      },
    });
  });
  await page.goto("/interviews/");
  const toggle = page.getByText("Estimate the cost of extra reports", { exact: true });
  await expect(toggle).toBeVisible();
  expect(walletReads).toBe(0);
  await toggle.click();
  await expect(page.getByText("Your free allowance covers this plan.")).toBeVisible();
  await expect(page.getByText("Free uses left this week · 2 of 6")).toBeVisible();
  const count = page.getByLabel("Reports you still plan to generate this week");
  await count.selectOption("4");
  await expect(page.getByText("Your balance covers these reports.")).toBeVisible();
  await count.selectOption("9");
  await expect(page.getByText("Covered by free allowance · 2")).toBeVisible();
  await expect(page.getByText("From existing credits · 2")).toBeVisible();
  await expect(page.getByText("Reports beyond your current balance · 5")).toBeVisible();
  await expect(page.getByText("Estimated subtotal · $32.00")).toBeVisible();
  await expect(page.getByText("Packs needed · 2 · Credits left after use · 3")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(walletReads).toBe(1);
  await toggle.click();
  await expect(count).toHaveCount(0);
  for (const scenario of ["another owner", "sandbox", "paused"]) {
    owner = scenario === "another owner" ? anotherOwner : ownerId;
    paused = scenario === "paused";
    mode = scenario === "sandbox" ? "sandbox" : "live";
    await toggle.click();
    const outcome = page.getByText(
      paused ? /while purchases are paused/ : /Could not check the allowance/,
    );
    await expect(outcome).toBeVisible();
    await expect(count).toHaveCount(paused ? 1 : 0);
    await expect(page.getByText(/Estimated subtotal/)).toHaveCount(0);
    await toggle.click();
    await expect(outcome).toHaveCount(0);
  }
  expect(walletReads).toBe(4);
  paused = false;
  await toggle.click();
  await expect(page.getByText("Estimated subtotal · $32.00")).toBeVisible();
  allowance.consumed = 5;
  await page.getByRole("button", { name: "Refresh allowance and estimate" }).click();
  await expect(page.getByText("Free uses left this week · 0 of 6")).toBeVisible();
  await expect(page.getByText("Reports beyond your current balance · 7")).toBeVisible();
  expect(walletReads).toBe(6);
  expect(unexpected).toEqual([]);
});

test("plans with the weekly free allowance alone and retires stale estimates", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.clock.install({ time: new Date("2026-12-13T23:59:15Z") });
  let reads = 0;
  const unexpected: string[] = [];
  await page.route(sdkUrl, (r) => {
    unexpected.push("sdk");
    return r.abort();
  });
  await page.route("**/api/v1/interviews**", (r) => {
    const path = new URL(r.request().url()).pathname.replace(/\/$/, "");
    if (r.request().method() === "GET" && path === "/api/v1/interviews")
      return r.fulfill({
        json: {
          data: { ownerId, sessions: [], reportEnabled: true, recipients: ["Fixture provider"] },
        },
      });
    if (r.request().method() === "GET" && path === "/api/v1/interviews/report-budget") {
      reads++;
      return r.fulfill({
        json: {
          data: {
            ownerId,
            allowance: {
              feature: "interview",
              limit: 4,
              reserved: reads === 1 ? 1 : 0,
              consumed: reads === 1 ? 1 : 0,
              periodStart: reads === 1 ? "2026-12-07T00:00:00Z" : "2026-12-14T00:00:00Z",
            },
            funding: { mode: "free" },
          },
        },
      });
    }
    unexpected.push(path);
    return r.abort();
  });
  await page.goto("/interviews/");
  const summary = page.getByText("Plan this week’s interview reports", { exact: true });
  await expect(summary).toBeVisible();
  expect(reads).toBe(0);
  await summary.click();
  await expect(page.getByText("Free uses left this week · 2 of 4")).toBeVisible();
  await page.getByLabel("Reports you still plan to generate this week").selectOption("4");
  await expect(page.getByText("Reports beyond your current balance · 2")).toBeVisible();
  await expect(page.getByText(/Estimated subtotal|Available credits|Packs needed/)).toHaveCount(0);
  await page.clock.fastForward(60000);
  await expect(page.getByText(/This estimate has expired/)).toBeVisible();
  await expect(page.getByText("Free uses left this week · 2 of 4")).toHaveCount(0);
  await page.getByRole("button", { name: "Refresh allowance and estimate" }).click();
  await expect(page.getByText("Free uses left this week · 4 of 4")).toBeVisible();
  await expect(page.getByText("Your free allowance covers this plan.")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(reads).toBe(2);
  expect(unexpected).toEqual([]);
});
