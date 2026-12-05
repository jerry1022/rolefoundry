import { test, expect, type Page, type Route } from "@playwright/test";
test.skip(
  process.env.ROLEFOUNDRY_IDENTITY_ENABLED !== "true",
  "Connected UI; local transports mocked.",
);
const a = "00000000-0000-4000-8000-0000000000a1",
  b = "00000000-0000-4000-8000-0000000000b2";
type Panel = "interviews" | "evidence" | "learning-plans";
const gate = () => {
  let release!: () => void;
  const promise = new Promise<void>((r) => (release = r));
  return { promise, release };
};
const frame = (page: Page) =>
  page.evaluate(
    () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
  );
async function mock(page: Page) {
  const state = {
    owner: a as string | null,
    denied: 401,
    reminders: false,
    secondOwner: undefined as string | undefined,
    override: {} as Partial<Record<Panel, string | null>>,
    hold: null as
      null | ((route: Route, owner: string, path: string, json: unknown) => Promise<void>),
  };
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/\/+$/, "").split("/").at(-1)!,
      owner = state.owner;
    if (!owner) {
      await route.fulfill({
        status: state.denied,
        json: { error: { code: "RF_UNAUTHORIZED", message: "Sign in to continue." } },
      });
      return;
    }
    const label = owner === a ? "A private evidence" : "B private evidence";
    const envelopeOwner = Object.hasOwn(state.override, path)
      ? (state.override[path as Panel] ?? undefined)
      : owner;
    let json: unknown = { data: [] };
    if (path === "applications")
      json = {
        ownerId: owner,
        data: state.reminders
          ? [
              {
                id: owner,
                ownerId: owner,
                revision: 1,
                cycle: 1,
                targetKind: "external",
                externalUrl: null,
                jobId: null,
                jobVersionId: null,
                title: "Synthetic target",
                company: "Fixture",
                sources: [],
                available: false,
                stage: "Saved",
                note: "",
                confirmationReference: null,
                resume: null,
                followUps: [
                  {
                    id: owner,
                    title: owner === a ? "A private reminder" : "B private reminder",
                    dueAt: "2026-12-01T00:00:00Z",
                    completed: false,
                    createdAt: "2026-12-01T00:00:00Z",
                  },
                ],
                createdAt: "2026-12-01T00:00:00Z",
                updatedAt: "2026-12-01T00:00:00Z",
              },
            ]
          : [],
        nextCursor: null,
      };
    if (path === "interviews")
      json = {
        data: {
          ownerId: envelopeOwner,
          sessions: [
            {
              id: owner,
              locale: "en",
              level: "mid",
              weekly_hours: 2,
              revision: 1,
              state: "active",
              answers: { project: label },
              report: null,
              error_code: null,
              attempts: 0,
              retake_of: null,
              created_at: "2026-12-01T00:00:00Z",
              updated_at: "2026-12-01T00:00:00Z",
              lease_until: null,
            },
          ],
        },
      };
    if (
      path === "evidence" &&
      Number(new URL(route.request().url()).searchParams.get("limit")) > 50
    ) {
      await route.fulfill({
        status: 400,
        json: {
          error: { code: "RF_INVALID_INPUT", message: "Check the profile fields and try again." },
        },
      });
      return;
    }
    if (path === "evidence")
      json = {
        ownerId: envelopeOwner,
        data: [
          {
            id: owner,
            versionId: owner,
            version: 1,
            source: "portfolio-reference",
            label,
            context: "Synthetic supporting detail",
            observedAt: "2026-12-01T00:00:00Z",
            createdAt: "2026-12-01T00:00:00Z",
            skills: ["rag"],
            claimedLevel: null,
            url: "https://example.com/demo",
            sourceRef: null,
            sourceVersion: "1",
            rubricVersion: null,
            outcome: null,
            reviewState: "unreviewed",
          },
        ],
        nextCursor: null,
        revision: 1,
        dictionaryVersion: 1,
      };
    if (path === "evidence" && state.secondOwner !== undefined) {
      const chunk = json as {
        ownerId: string;
        data: { id: string; versionId: string; label: string }[];
        nextCursor: string | null;
      };
      if (!new URL(route.request().url()).searchParams.has("cursor")) chunk.nextCursor = "second";
      else {
        chunk.ownerId = state.secondOwner;
        chunk.data = chunk.data.map((row) => ({
          ...row,
          id: b,
          versionId: b,
          label: "Second private evidence",
        }));
      }
    }
    if (path === "learning-plans") json = { ownerId: envelopeOwner, data: [], nextCursor: null };
    if (path === "daily")
      json = {
        data: {
          ownerId: owner,
          weeklyHours: 5,
          packets: [],
          projects: [],
          feedback: [],
          radar: { hasPreferences: false, lastReviewedAt: null },
        },
      };
    if (state.hold) await state.hold(route, owner, path, json);
    else await route.fulfill({ json });
  });
  return state;
}
async function ready(page: Page, label = "A private evidence") {
  await expect(page.getByRole("heading", { name: label, exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Refresh activity", exact: true })).toBeEnabled();
}
for (const panel of ["interviews", "evidence", "learning-plans"] as const)
  for (const kind of ["different", "missing"] as const) {
    test(`rejects ${kind} owner metadata from ${panel}`, async ({ page }) => {
      const state = await mock(page);
      state.override[panel] = kind === "different" ? b : null;
      await page.goto("/workspace/");
      await expect(
        page.getByText(
          "Your account changed or signed out. Sign in and refresh your private activity.",
          { exact: true },
        ),
      ).toBeVisible();
      await expect(page.getByText("A private evidence", { exact: true })).toHaveCount(0);
      await expect(page.locator(".career-stats strong")).toHaveText(["—", "—", "—"]);
      await expect(page.locator(`a[href="/interviews/?session=${a}"]`)).toHaveCount(0);
    });
  }
test("hides the previous snapshot on focus before a new owner replies", async ({ page }) => {
  const state = await mock(page),
    hold = gate();
  try {
    await page.goto("/workspace/");
    await ready(page);
    state.owner = b;
    state.hold = async (route, owner, _path, json) => {
      if (owner === b) await hold.promise;
      await route.fulfill({ json });
    };
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(page.getByText("A private evidence", { exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Loading…", exact: true })).toBeDisabled();
    hold.release();
    await ready(page, "B private evidence");
    await expect(page.locator(`a[href="/interviews/?session=${a}"]`)).toHaveCount(0);
    await expect(page.locator(`a[href="/interviews/?session=${b}"]`)).toBeVisible();
  } finally {
    hold.release();
  }
});
for (const status of [401, 403])
  test(`clears private activity on ${status} and recovers for a verified new owner`, async ({
    page,
  }) => {
    const state = await mock(page);
    await page.goto("/workspace/");
    await ready(page);
    state.owner = null;
    state.denied = status;
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(page.getByText("A private evidence", { exact: true })).toHaveCount(0);
    await expect(
      page.getByText(
        "Your account changed or signed out. Sign in and refresh your private activity.",
        { exact: true },
      ),
    ).toBeVisible();
    state.owner = b;
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await ready(page, "B private evidence");
    await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
  });
for (const stale of ["success", "error"] as const)
  test(`ignores delayed prior-owner ${stale} after a newer verified snapshot`, async ({ page }) => {
    const state = await mock(page),
      hold = gate(),
      entered = gate();
    let captured = false;
    state.hold = async (route, owner, path, json) => {
      if (owner === a && path === "interviews" && !captured) {
        captured = true;
        entered.release();
        await hold.promise;
        if (stale === "error") {
          await route.fulfill({
            status: 401,
            json: { error: { code: "RF_UNAUTHORIZED", message: "Old session expired" } },
          });
          return;
        }
      }
      await route.fulfill({ json });
    };
    try {
      await page.goto("/workspace/");
      await entered.promise;
      state.owner = b;
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await ready(page, "B private evidence");
      const oldReply = page.waitForResponse((r) =>
        new URL(r.url()).pathname.replace(/\/+$/, "").endsWith("/interviews"),
      );
      hold.release();
      await oldReply;
      await frame(page);
      await ready(page, "B private evidence");
      await expect(page.getByText("A private evidence", { exact: true })).toHaveCount(0);
      await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
    } finally {
      hold.release();
      entered.release();
    }
  });

test("a delayed notification permission cannot emit the prior owner's reminders", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const fixture = window as typeof window & {
      __notificationApproval?: () => void;
      __notificationCalls: string[];
    };
    fixture.__notificationCalls = [];
    Object.defineProperty(window, "Notification", {
      configurable: true,
      value: class {
        static requestPermission() {
          return new Promise<NotificationPermission>((resolve) => {
            fixture.__notificationApproval = () => resolve("granted");
          });
        }
        constructor(title: string) {
          fixture.__notificationCalls.push(title);
        }
      },
    });
  });
  const state = await mock(page);
  state.reminders = true;
  await page.goto("/workspace/");
  await ready(page);
  await page.getByRole("button", { name: "Show browser reminders", exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          typeof (window as unknown as { __notificationApproval?: () => void })
            .__notificationApproval,
      ),
    )
    .toBe("function");
  state.owner = b;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await ready(page, "B private evidence");
  await page.evaluate(() =>
    (window as unknown as { __notificationApproval: () => void }).__notificationApproval(),
  );
  await frame(page);
  expect(
    await page.evaluate(
      () => (window as unknown as { __notificationCalls: string[] }).__notificationCalls,
    ),
  ).toEqual([]);
  await page.getByRole("button", { name: "Show browser reminders", exact: true }).click();
  await page.evaluate(() =>
    (window as unknown as { __notificationApproval: () => void }).__notificationApproval(),
  );
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { __notificationCalls: string[] }).__notificationCalls,
      ),
    )
    .toEqual(["B private reminder"]);
});

for (const mixed of [false, true])
  test(`evidence pagination ${mixed ? "rejects a changed owner" : "retains the next same-owner page"}`, async ({
    page,
  }) => {
    const state = await mock(page);
    state.secondOwner = mixed ? b : a;
    await page.goto("/workspace/");
    if (mixed) {
      await expect(
        page.getByText(
          "Your account changed or signed out. Sign in and refresh your private activity.",
          { exact: true },
        ),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Second private evidence", exact: true }),
      ).toHaveCount(0);
      await expect(page.locator(".career-stats strong")).toHaveText(["—", "—", "—"]);
    } else {
      await ready(page);
      await expect(
        page.getByRole("heading", { name: "Second private evidence", exact: true }),
      ).toBeVisible();
      await expect(page.locator(".career-stats strong")).toHaveText(["0", "1", "2"]);
    }
  });
