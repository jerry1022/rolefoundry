import { test, expect, type Page, type Route } from "@playwright/test";
test.skip(
  process.env.ROLEFOUNDRY_IDENTITY_ENABLED !== "true",
  "Connected UI with synthetic transports.",
);
const a = "00000000-0000-4000-8000-0000000000a1",
  b = "00000000-0000-4000-8000-0000000000b2";
const gate = () => {
  let release!: () => void;
  const promise = new Promise<void>((r) => (release = r));
  return { promise, release };
};
const frame = (page: Page) =>
  page.evaluate(
    () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
  );
const preference = (ownerId: string) => ({
  ownerId,
  revision: 1,
  enabled: ownerId === a,
  locale: "en",
  followups: true,
  jobChanges: true,
  newJobs: false,
  history: [
    {
      id: ownerId,
      state: ownerId === a ? "accepted" : "canceled",
      createdAt: "2026-12-01T00:00:00Z",
      settledAt: "2026-12-01T00:00:01Z",
    },
  ],
});
type View = ReturnType<typeof preference>;
async function mock(page: Page) {
  const state = {
    owner: a as string | null,
    dailyUnavailable: false,
    reads: [] as string[],
    saves: [] as { owner: string; body: Record<string, unknown> }[],
    preferences: { [a]: preference(a), [b]: preference(b) } as Record<string, View>,
    readHook: null as null | ((route: Route, owner: string, view: View) => Promise<void>),
    saveHook: null as
      null | ((route: Route, owner: string, body: Record<string, unknown>) => Promise<void>),
  };
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/\/+$/, "").split("/").at(-1),
      owner = state.owner;
    const denied = async () =>
      route.fulfill({
        status: 401,
        json: { error: { code: "RF_UNAUTHORIZED", message: "Sign in to continue." } },
      });
    if (!owner) {
      await denied();
      return;
    }
    if (path === "notifications") {
      if (route.request().method() === "PATCH") {
        const body = route.request().postDataJSON();
        state.saves.push({ owner, body });
        if (body.expectedOwnerId !== owner) {
          await denied();
          return;
        }
        if (state.saveHook) {
          await state.saveHook(route, owner, body);
          return;
        }
        const { expectedOwnerId: _owner, expectedRevision, ...input } = body;
        if (expectedRevision !== state.preferences[owner].revision) {
          await route.fulfill({
            status: 409,
            json: { error: { code: "RF_CONFLICT", message: "Reload preferences" } },
          });
          return;
        }
        state.preferences[owner] = {
          ...state.preferences[owner],
          ...input,
          revision: state.preferences[owner].revision + 1,
        };
        await route.fulfill({ json: { data: state.preferences[owner] } });
        return;
      }
      state.reads.push(owner);
      const view = structuredClone(state.preferences[owner]);
      if (state.readHook) await state.readHook(route, owner, view);
      else await route.fulfill({ json: { data: view } });
      return;
    }
    let json: unknown = { data: [] };
    if (path === "applications") json = { ownerId: owner, data: [], nextCursor: null };
    if (path === "interviews")
      json = { data: { ownerId: owner, sessions: [], reportEnabled: false, recipients: [] } };
    if (path === "evidence")
      json = { ownerId: owner, data: [], nextCursor: null, revision: 1, dictionaryVersion: 1 };
    if (path === "learning-plans") json = { ownerId: owner, data: [], nextCursor: null };
    if (path === "daily" && state.dailyUnavailable) {
      await route.fulfill({
        status: 503,
        json: {
          error: { code: "RF_UNAVAILABLE", message: "Daily summary temporarily unavailable" },
        },
      });
      return;
    }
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
    await route.fulfill({ json });
  });
  return state;
}
const panel = (page: Page) => page.locator("#email-reminders");
const toggle = (page: Page) =>
  panel(page).getByRole("checkbox", { name: "Enable daily email summary", exact: true });
const save = (page: Page) =>
  panel(page).getByRole("button", { name: "Save email preferences", exact: true });
async function ready(page: Page, enabled = true) {
  await expect(toggle(page)).toBeVisible();
  if (enabled) await expect(toggle(page)).toBeChecked();
  else await expect(toggle(page)).not.toBeChecked();
}

test("clears old preferences and history before loading the next verified owner", async ({
  page,
}) => {
  const state = await mock(page),
    hold = gate(),
    entered = gate();
  try {
    await page.goto("/workspace/");
    await ready(page);
    await expect(
      panel(page).getByRole("listitem").filter({ hasText: "Accepted by mail server" }),
    ).toBeVisible();
    state.owner = b;
    state.readHook = async (route, owner, view) => {
      if (owner === b) {
        entered.release();
        await hold.promise;
      }
      await route.fulfill({ json: { data: view } });
    };
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await entered.promise;
    await expect(toggle(page)).toHaveCount(0);
    await expect(
      panel(page).getByRole("listitem").filter({ hasText: "Accepted by mail server" }),
    ).toHaveCount(0);
    hold.release();
    await ready(page, false);
    await expect(
      panel(page).getByRole("listitem").filter({ hasText: "Email canceled" }),
    ).toBeVisible();
    expect(state.reads).toContain(b);
    expect(state.saves).toEqual([]);
    await toggle(page).check();
    await save(page).click();
    await expect(panel(page).getByRole("status")).toHaveText("Email reminder preferences saved.");
    expect(state.saves[0].body.expectedOwnerId).toBe(b);
    expect(state.preferences[a].enabled).toBe(true);
  } finally {
    hold.release();
    entered.release();
  }
});
for (const receipt of ["different", "missing"] as const)
  test(`does not display a ${receipt}-owner preference response`, async ({ page }) => {
    const state = await mock(page);
    state.readHook = async (route, _owner, view) => {
      await route.fulfill({
        json: { data: { ...view, ownerId: receipt === "different" ? b : undefined } },
      });
    };
    await page.goto("/workspace/");
    await expect(panel(page).getByRole("status")).toHaveText(
      "Email reminder settings could not be loaded. Sign in and try again.",
    );
    await expect(toggle(page)).toHaveCount(0);
    await expect(
      panel(page).getByRole("listitem").filter({ hasText: "Accepted by mail server" }),
    ).toHaveCount(0);
    expect(state.saves).toEqual([]);
  });
test("a silent account change rejects the stale owner precondition without changing the next preferences", async ({
  page,
}) => {
  const state = await mock(page);
  await page.goto("/workspace/");
  await ready(page);
  state.owner = b;
  await save(page).click();
  await expect(panel(page).getByRole("status")).toHaveText(
    "Email reminder settings could not be saved. Refresh activity and try again.",
  );
  await expect(toggle(page)).toHaveCount(0);
  expect(state.preferences[b].enabled).toBe(false);
  expect(state.saves[0].body.expectedOwnerId).toBe(a);
  await page.getByRole("button", { name: "Refresh activity", exact: true }).click();
  await ready(page, false);
});
test("authorization loss removes the notification form and history", async ({ page }) => {
  const state = await mock(page);
  await page.goto("/workspace/");
  await ready(page);
  state.owner = null;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(
    page.getByText(
      "Your account changed or signed out. Sign in and refresh your private activity.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
  state.owner = b;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await ready(page, false);
  expect(state.saves).toEqual([]);
});
test("a delayed old listing cannot restore its preferences after a different owner loads", async ({
  page,
}) => {
  const state = await mock(page),
    hold = gate(),
    entered = gate(),
    settled = gate();
  let captured = false;
  state.readHook = async (route, owner, view) => {
    if (owner === a && !captured) {
      captured = true;
      entered.release();
      await hold.promise;
      try {
        await route.fulfill({ json: { data: view } });
      } finally {
        settled.release();
      }
    } else await route.fulfill({ json: { data: view } });
  };
  try {
    await page.goto("/workspace/");
    await entered.promise;
    state.owner = b;
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await ready(page, false);
    hold.release();
    await settled.promise;
    await frame(page);
    await ready(page, false);
    await expect(
      panel(page).getByRole("listitem").filter({ hasText: "Accepted by mail server" }),
    ).toHaveCount(0);
  } finally {
    hold.release();
    entered.release();
    settled.release();
  }
});
for (const older of ["success", "error"] as const)
  test(`a late old save ${older} cannot change or unlock the next owner's save`, async ({
    page,
  }) => {
    const state = await mock(page),
      old = gate(),
      next = gate(),
      oldEntered = gate(),
      nextEntered = gate(),
      oldSettled = gate();
    state.saveHook = async (route, owner, body) => {
      if (owner === a) {
        oldEntered.release();
        await old.promise;
        try {
          await route.fulfill(
            older === "error"
              ? {
                  status: 401,
                  json: { error: { code: "RF_UNAUTHORIZED", message: "Old account expired" } },
                }
              : { json: { data: { ...state.preferences[a], enabled: false, revision: 2 } } },
          );
        } finally {
          oldSettled.release();
        }
      } else {
        nextEntered.release();
        await next.promise;
        await route.fulfill({
          json: { data: { ...state.preferences[b], enabled: body.enabled, revision: 2 } },
        });
      }
    };
    try {
      await page.goto("/workspace/");
      await ready(page);
      await toggle(page).uncheck();
      await save(page).click();
      await oldEntered.promise;
      state.owner = b;
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await ready(page, false);
      await toggle(page).check();
      await save(page).click();
      await nextEntered.promise;
      old.release();
      await oldSettled.promise;
      await frame(page);
      await expect(
        panel(page).getByRole("button", { name: "Loading…", exact: true }),
      ).toBeDisabled();
      await expect(panel(page).getByRole("status")).toHaveCount(0);
      expect(state.saves.map((s) => s.body.expectedOwnerId)).toEqual([a, b]);
      next.release();
      await expect(panel(page).getByRole("status")).toHaveText("Email reminder preferences saved.");
      await ready(page, true);
    } finally {
      old.release();
      next.release();
      oldEntered.release();
      nextEntered.release();
      oldSettled.release();
    }
  });
test("queues one explicit preference save for duplicate clicks", async ({ page }) => {
  const state = await mock(page),
    hold = gate(),
    entered = gate();
  state.saveHook = async (route, owner) => {
    entered.release();
    await hold.promise;
    await route.fulfill({ json: { data: { ...state.preferences[owner], revision: 2 } } });
  };
  try {
    await page.goto("/workspace/");
    await ready(page);
    await save(page).evaluate((button) => {
      for (let n = 0; n < 2; n++) button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await entered.promise;
    expect(state.saves).toHaveLength(1);
    hold.release();
    await expect(panel(page).getByRole("status")).toHaveText("Email reminder preferences saved.");
  } finally {
    hold.release();
    entered.release();
  }
});

test("a failed daily summary does not prevent an identified owner from disabling email reminders", async ({
  page,
}) => {
  const state = await mock(page);
  state.dailyUnavailable = true;
  await page.goto("/workspace/");
  await ready(page);
  await toggle(page).uncheck();
  await save(page).click();
  await expect(panel(page).getByRole("status")).toHaveText("Email reminder preferences saved.");
  expect(state.preferences[a].enabled).toBe(false);
  expect(state.saves[0].body.expectedOwnerId).toBe(a);
});
