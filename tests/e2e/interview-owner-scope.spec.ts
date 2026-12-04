import { test, expect, type Page, type Route } from "@playwright/test";

test.skip(
  process.env.ROLEFOUNDRY_IDENTITY_ENABLED !== "true",
  "Requires connected UI; all transports are mocked.",
);
const ownerA = "00000000-0000-4000-8000-0000000000a1",
  ownerB = "00000000-0000-4000-8000-0000000000b2";
const sessionA = "00000000-0000-4000-8000-000000000001",
  sessionB = "00000000-0000-4000-8000-000000000002";
function session(id = sessionA, answer = "Owner A saved answer", state = "active") {
  return {
    id,
    locale: "en",
    level: "mid",
    weekly_hours: 2,
    revision: 1,
    state,
    answers: { project: answer },
    report: null,
    error_code: null,
    attempts: 0,
    retake_of: null,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    lease_until: null,
  };
}
const list = (ownerId: string, sessions: ReturnType<typeof session>[], reportEnabled = false) => ({
  data: { ownerId, sessions, reportEnabled, recipients: [] },
});
const error = (code: string, message: string) => ({ error: { code, message } });
async function mock(page: Page, handler: (route: Route, path: string) => Promise<void>) {
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/\/+$/, "");
    if (!path.startsWith("/api/v1/interviews")) {
      await route.fulfill({ status: 401, json: error("RF_UNAUTHORIZED", "Sign in to continue.") });
      return;
    }
    await handler(route, path);
  });
}
async function open(page: Page) {
  await page.getByRole("button", { name: "AI application engineering", exact: false }).click();
}
for (const [status, code] of [
  [401, "RF_UNAUTHORIZED"],
  [403, "RF_FORBIDDEN"],
] as const) {
  test(`clears private interview state on ${status} and recovers only from the verified listing`, async ({
    page,
  }) => {
    let denied = false,
      answer = "Owner A saved answer";
    await mock(page, async (route) => {
      await route.fulfill(
        denied
          ? { status, json: error(code, "Sign in to continue.") }
          : { json: list(ownerA, [session(sessionA, answer)]) },
      );
    });
    await page.goto("/interviews/");
    await open(page);
    await expect(page.getByRole("textbox", { name: "Your answer", exact: true })).toHaveValue(
      answer,
    );
    denied = true;
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(page.locator(".notice[role=alert]")).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Your answer", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Start practice", exact: true })).toBeDisabled();
    expect(
      await page
        .locator("textarea")
        .evaluateAll((nodes) => nodes.map((n) => (n as HTMLTextAreaElement).value)),
    ).not.toContain(answer);
    denied = false;
    answer = "Owner A server recovery";
    await page.getByRole("button", { name: "Reload", exact: true }).click();
    await open(page);
    await expect(page.getByRole("textbox", { name: "Your answer", exact: true })).toHaveValue(
      answer,
    );
  });
}

test("a new verified owner clears old drafts and a delayed save cannot finish or restore the old interview", async ({
  page,
}) => {
  let currentOwner = ownerA,
    saves = 0,
    finishes = 0,
    release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await mock(page, async (route, path) => {
    if (route.request().method() === "PATCH") {
      saves++;
      const input = route.request().postDataJSON();
      await gate;
      await route
        .fulfill({ json: { data: { ...session(), answers: input.answers, revision: 2 } } })
        .catch(() => {});
      return;
    }
    if (path.endsWith("/finish")) {
      finishes++;
      await route.fulfill({ json: { data: session() } });
      return;
    }
    await route.fulfill({
      json:
        currentOwner === ownerA
          ? list(ownerA, [session()])
          : list(ownerB, [session(sessionB, "Owner B saved answer")]),
    });
  });
  await page.goto("/interviews/");
  await open(page);
  await page
    .getByRole("textbox", { name: "Your answer", exact: true })
    .fill("Owner A unsaved draft");
  await page.getByRole("button", { name: "Finish and review", exact: true }).click();
  await expect.poll(() => saves).toBe(1);
  currentOwner = ownerB;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByRole("textbox", { name: "Your answer", exact: true })).toHaveCount(0);
  release();
  await open(page);
  await expect(page.getByRole("textbox", { name: "Your answer", exact: true })).toHaveValue(
    "Owner B saved answer",
  );
  await page.getByRole("button", { name: "中文 繁體中文", exact: true }).click();
  expect(
    await page
      .locator("textarea")
      .evaluateAll((nodes) => nodes.map((n) => (n as HTMLTextAreaElement).value)),
  ).not.toContain("Owner A unsaved draft");
  expect(finishes).toBe(0);
});

test("a transient failure preserves the editable unsaved answer", async ({ page }) => {
  let unavailable = false;
  await mock(page, async (route) => {
    await route.fulfill(
      unavailable
        ? { status: 503, json: error("RF_UNAVAILABLE", "The service is temporarily unavailable.") }
        : { json: list(ownerA, [session()]) },
    );
  });
  await page.goto("/interviews/");
  await open(page);
  unavailable = true;
  await page
    .getByRole("textbox", { name: "Your answer", exact: true })
    .fill("Recoverable unsaved answer");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.locator(".notice[role=alert]")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Your answer", exact: true })).toHaveValue(
    "Recoverable unsaved answer",
  );
  await expect(page.getByRole("textbox", { name: "Your answer", exact: true })).toBeEditable();
});

test("a consent-required report error preserves the owned transcript", async ({ page }) => {
  await mock(page, async (route, path) => {
    await route.fulfill(
      path.endsWith("/report")
        ? {
            status: 403,
            json: error("RF_CONSENT_REQUIRED", "Current consent is required for this analysis."),
          }
        : { json: list(ownerA, [session(sessionA, "Owned sealed answer", "sealed")], true) },
    );
  });
  await page.goto("/interviews/");
  await open(page);
  await expect(
    page.getByRole("heading", { name: "Your transcript is ready", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Generate feedback", exact: true }).click();
  await expect(page.locator(".notice[role=alert]")).toBeVisible();
  await expect(page.getByText("Owned sealed answer", { exact: true })).toBeVisible();
});

test("a late obsolete listing error cannot clear a newer successful owner check", async ({
  page,
}) => {
  let calls = 0,
    hold = false,
    release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await mock(page, async (route) => {
    calls++;
    if (hold) {
      hold = false;
      await gate;
      await route.fulfill({ status: 401, json: error("RF_UNAUTHORIZED", "Sign in to continue.") });
      return;
    }
    await route.fulfill({ json: list(ownerA, [session()]) });
  });
  await page.goto("/interviews/");
  await open(page);
  const baseline = calls;
  hold = true;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect.poll(() => calls).toBe(baseline + 1);
  const newerResponse = page.waitForResponse(
    (r) => r.url().includes("/api/v1/interviews") && r.status() === 200,
  );
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect.poll(() => calls).toBe(baseline + 2);
  await (await newerResponse).finished();
  const obsoleteResponse = page.waitForResponse(
    (r) => r.url().includes("/api/v1/interviews") && r.status() === 401,
  );
  release();
  await (await obsoleteResponse).finished();
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
  await page.getByRole("textbox", { name: "Your answer", exact: true }).focus();
  await expect(page.getByRole("textbox", { name: "Your answer", exact: true })).toHaveValue(
    "Owner A saved answer",
  );
  await expect(page.locator(".notice[role=alert]")).toHaveCount(0);
});
