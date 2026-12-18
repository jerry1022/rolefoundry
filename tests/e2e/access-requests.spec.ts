import { test, expect, type Page, type Route } from "@playwright/test";
const connected = process.env.ROLEFOUNDRY_IDENTITY_ENABLED === "true";
const ownerA = "00000000-0000-4000-8000-0000000000a1",
  ownerB = "00000000-0000-4000-8000-0000000000b2";
const gate = () => {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => (release = resolve));
  return { promise, release };
};
const frame = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
function record(owner: string) {
  return {
    id:
      owner === ownerA
        ? "00000000-0000-4000-8000-000000000001"
        : "00000000-0000-4000-8000-000000000002",
    email: owner === ownerA ? "request-a@example.invalid" : "request-b@example.invalid",
    locale: "en",
    revision: 1,
    status: "pending",
    createdAt: "2026-12-04T00:00:00Z",
    expiresAt: "2026-12-18T00:00:00Z",
    reviewedAt: null,
    invitationExpiresAt: null,
    mailState: "none",
    mailAttempts: 0,
    mailSettledAt: null,
  };
}
async function administration(page: Page) {
  const control = {
    owner: ownerA as string | null,
    reads: 0,
    posts: [] as { id: string; body: Record<string, unknown> }[],
    records: { [ownerA]: record(ownerA), [ownerB]: record(ownerB) } as Record<
      string,
      ReturnType<typeof record>
    >,
    onList: null as null | ((route: Route, owner: string, data: unknown) => Promise<void>),
    onReview: null as null | ((route: Route, owner: string) => Promise<void>),
  };
  const error = { error: { code: "RF_UNAUTHORIZED", message: "Sign in to continue." } };
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/\/+$/, ""),
      owner = control.owner;
    if (path === "/api/v1/identity/session") {
      await route.fulfill(
        owner ? { json: { data: { userId: owner, role: "admin" } } } : { status: 401, json: error },
      );
      return;
    }
    if (path === "/api/v1/identity/admin/access-requests") {
      control.reads++;
      if (!owner) {
        await route.fulfill({ status: 401, json: error });
        return;
      }
      const data = { ownerId: owner, data: [control.records[owner]], nextCursor: null };
      if (control.onList) await control.onList(route, owner, data);
      else await route.fulfill({ json: data });
      return;
    }
    if (
      path.startsWith("/api/v1/identity/admin/access-requests/") &&
      route.request().method() === "POST"
    ) {
      const body = route.request().postDataJSON(),
        id = path.split("/").at(-2)!;
      control.posts.push({ id, body });
      if (!owner || body.expectedOwnerId !== owner) {
        await route.fulfill({ status: 401, json: error });
        return;
      }
      if (control.onReview) {
        await control.onReview(route, owner);
        return;
      }
      Object.assign(control.records[owner], {
        status: "approved",
        mailState: "queued",
        revision: 2,
      });
      await route.fulfill({ json: { data: { reviewed: true, ownerId: owner } } });
      return;
    }
    if (
      path.includes("/identity/admin/invitations") ||
      path.includes("/identity/admin/quota-policies")
    ) {
      await route.fulfill({ json: { data: [], nextCursor: null } });
      return;
    }
    await route.fulfill({ json: { data: [] } });
  });
  return control;
}
async function openQueue(page: Page) {
  await page.goto("/account/");
  await expect(
    page.getByRole("region", { name: "Visitor access requests", exact: true }),
  ).toBeVisible();
}
test.describe("connected access requests", () => {
  test.skip(!connected, "Requires connected UI; transports are mocked.");
  test("requires deliberate opt-in, submits once and clears contact permission after reload", async ({
    page,
  }) => {
    const submitted: unknown[] = [],
      privateReads: string[] = [],
      hold = gate();
    await page.route("**/api/v1/**", async (route) => {
      const path = new URL(route.request().url()).pathname.replace(/\/+$/, "");
      if (path !== "/api/v1/identity/access-requests") {
        privateReads.push(path);
        await route.fulfill({
          status: 401,
          json: { error: { code: "RF_UNAUTHORIZED", message: "Sign in to continue." } },
        });
        return;
      }
      submitted.push(route.request().postDataJSON());
      await hold.promise;
      await route.fulfill({ status: 202, json: { data: { received: true } } });
    });
    try {
      await page.goto("/request-access/");
      await expect(page.locator(".breadcrumb strong")).toHaveText("Request workspace access");
      await expect(
        page.getByRole("heading", { name: "Request workspace access", exact: true }),
      ).toBeVisible();
      await page.getByLabel("Email address", { exact: true }).fill("visitor@example.invalid");
      const goals = page.getByRole("region", { name: "What would you like to do first?" });
      for (const [label, href] of [
        ["Find openings", "/jobs/"],
        ["Prepare to apply", "/prepare/"],
        ["Practice an interview", "/interviews/sample/#sample-review"],
      ]) {
        await goals.getByRole("button", { name: label }).click();
        const action = goals.getByRole("link");
        await expect(action).toHaveAttribute("href", href);
        await expect(action).toHaveAttribute("rel", "noopener noreferrer");
        await expect(action).toHaveAttribute("target", "_blank");
      }
      expect(submitted).toEqual([]);
      await expect(page.getByLabel("Email address",{exact:true})).toHaveValue("visitor@example.invalid");
      await page.getByRole("button", { name: "Submit access request", exact: true }).click();
      expect(submitted).toEqual([]);
      await page.getByRole("checkbox").check();
      await page.getByRole("button", { name: "Submit access request", exact: true }).click();
      await expect(
        page.getByRole("button", { name: "Submitting request…", exact: true }),
      ).toBeDisabled();
      await page
        .locator(".access-request-form")
        .evaluate((form) => (form as HTMLFormElement).requestSubmit());
      expect(submitted).toHaveLength(1);
      expect(submitted[0]).toEqual({
        email: "visitor@example.invalid",
        locale: "en",
        policyVersion: "access-request-v1",
        contactPermission: true,
      });
      hold.release();
      await expect(
        page.getByText("Request received. If approved, use the invitation email to sign in.", {
          exact: true,
        }),
      ).toBeVisible();
      await expect(page.getByLabel("Email address", { exact: true })).toHaveValue("");
      await expect(page.getByRole("checkbox")).not.toBeChecked();
      await page.getByRole("checkbox").check();
      await page.reload();
      await expect(page.getByRole("checkbox")).not.toBeChecked();
      expect(privateReads).toEqual([]);
      expect(submitted).toHaveLength(1);
    } finally {
      hold.release();
    }
  });
  test("discards the previous administrator's contact and confirmation during an owner change", async ({
    page,
  }) => {
    const control = await administration(page),
      hold = gate();
    await openQueue(page);
    await expect(
      page.getByRole("heading", { name: "request-a@example.invalid", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Review approval", exact: true }).click();
    control.owner = ownerB;
    control.onList = async (route, owner, data) => {
      if (owner === ownerB) await hold.promise;
      await route.fulfill({ json: data });
    };
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(page.getByText("request-a@example.invalid", { exact: true })).toHaveCount(0);
    await expect(page.getByRole("group", { name: "Confirm access request action" })).toHaveCount(0);
    expect(control.posts).toEqual([]);
    hold.release();
    await expect(
      page.getByRole("heading", { name: "request-b@example.invalid", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Review approval", exact: true }).click();
    await page.getByRole("button", { name: "Approve and queue invitation", exact: true }).click();
    await expect(page.getByText("Workspace access approved", { exact: true })).toBeVisible();
    expect(control.posts).toHaveLength(1);
    expect(control.posts[0]).toEqual({
      id: control.records[ownerB].id,
      body: { expectedOwnerId: ownerB, expectedRevision: 1, decision: "approve" },
    });
  });
  test("clears contact data after authorization loss and recovers only from a new verified listing", async ({
    page,
  }) => {
    const control = await administration(page);
    await openQueue(page);
    await expect(
      page.getByRole("heading", { name: "request-a@example.invalid", exact: true }),
    ).toBeVisible();
    control.owner = null;
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(page.getByText("request-a@example.invalid", { exact: true })).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "Sign in with an invitation.", exact: true }),
    ).toBeVisible();
    control.owner = ownerB;
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "request-b@example.invalid", exact: true }),
    ).toBeVisible();
    expect(control.posts).toEqual([]);
    // Browser focus/visibility events may legitimately refresh more than once.
    // Assert the privacy boundary rather than a machine-dependent request count.
    await expect(
      page.getByRole("heading", { name: "request-a@example.invalid", exact: true }),
    ).toHaveCount(0);
  });
  test("ignores a delayed old listing after a different owner has loaded", async ({ page }) => {
    const control = await administration(page),
      hold = gate();
    control.onList = async (route, owner, data) => {
      if (owner === ownerA) await hold.promise;
      await route.fulfill({ json: data });
    };
    try {
      await openQueue(page);
      await expect.poll(() => control.reads).toBeGreaterThan(0);
      control.owner = ownerB;
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await expect(
        page.getByRole("heading", { name: "request-b@example.invalid", exact: true }),
      ).toBeVisible();
      hold.release();
      await frame(page);
      await expect(page.getByText("request-a@example.invalid", { exact: true })).toHaveCount(0);
      await expect(
        page.getByRole("heading", { name: "request-b@example.invalid", exact: true }),
      ).toBeVisible();
      expect(control.posts).toEqual([]);
    } finally {
      hold.release();
    }
  });
  test("late prior-owner mutation errors cannot clear or unlock the current review", async ({
    page,
  }) => {
    const control = await administration(page),
      a = gate(),
      b = gate();
    control.onReview = async (route, owner) => {
      if (owner === ownerA) {
        await a.promise;
        await route.fulfill({
          status: 401,
          json: { error: { code: "RF_UNAUTHORIZED", message: "Old administrator signed out." } },
        });
      } else {
        await b.promise;
        Object.assign(control.records[ownerB], {
          status: "approved",
          mailState: "queued",
          revision: 2,
        });
        await route.fulfill({ json: { data: { reviewed: true, ownerId: ownerB } } });
      }
    };
    try {
      await openQueue(page);
      await expect(
        page.getByRole("heading", { name: "request-a@example.invalid", exact: true }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Review approval", exact: true }).click();
      await page.getByRole("button", { name: "Approve and queue invitation", exact: true }).click();
      await expect.poll(() => control.posts.length).toBe(1);
      control.owner = ownerB;
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await expect(
        page.getByRole("heading", { name: "request-b@example.invalid", exact: true }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Review approval", exact: true }).click();
      await page.getByRole("button", { name: "Approve and queue invitation", exact: true }).click();
      await expect.poll(() => control.posts.length).toBe(2);
      a.release();
      await frame(page);
      await expect(
        page.getByRole("heading", { name: "request-b@example.invalid", exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Approve and queue invitation", exact: true }),
      ).toBeDisabled();
      b.release();
      await expect(page.getByText("Workspace access approved", { exact: true })).toBeVisible();
      await expect(page.getByText("Old administrator signed out.", { exact: true })).toHaveCount(0);
    } finally {
      a.release();
      b.release();
    }
  });
});
test("disconnected deployments offer preparation and practice without a pretend submission form", async ({
  page,
}) => {
  test.skip(connected, "Checks the disconnected build.");
  const requests: string[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).pathname.includes("/api/v1/identity/access-requests"))
      requests.push(r.url());
  });
  await page.goto("/request-access/");
  await expect(
    page.getByText(
      "Workspace access requests are available on the connected site. You can still prepare and practice here.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Submit access request", exact: true }),
  ).toHaveCount(0);
  await expect(
    page
      .locator(".access-request-page")
      .getByRole("link", { name: "Interview warm-up", exact: true }),
  ).toBeVisible();
  expect(requests).toEqual([]);
});
