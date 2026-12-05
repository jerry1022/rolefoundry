import { beforeAll, afterAll, it, expect } from "vitest";
import { chromium, expect as webExpect } from "@playwright/test";
import { LocalFixtures } from "../support/local-fixtures";
let stack: LocalFixtures;
beforeAll(async () => {
  stack = await LocalFixtures.open();
});
afterAll(async () => {
  await stack?.close();
});
it("binds notification reads and saves to the verified actor before changing preferences", async () => {
  const a = await stack.member(),
    b = await stack.member();
  const read = async (member: typeof a) => {
    const response = await stack.request("notifications", member);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    const value = (await response.json()).data;
    expect(value.ownerId).toBe(member.id);
    return value;
  };
  const beforeA = await read(a),
    beforeB = await read(b);
  expect(beforeA.enabled).toBe(false);
  expect(beforeB.enabled).toBe(false);
  const body = (view: typeof beforeA, ownerId: string, enabled: boolean) => ({
    expectedOwnerId: ownerId,
    expectedRevision: view.revision,
    enabled,
    locale: "en",
    followups: true,
    jobChanges: true,
    newJobs: false,
  });
  for (const [member, other, view] of [
    [a, b, beforeA],
    [b, a, beforeB],
  ] as const) {
    const wrong = await stack.request("notifications", member, "PATCH", body(view, other.id, true));
    expect(wrong.status).toBe(401);
    expect(wrong.headers.get("cache-control")).toContain("no-store");
    expect(await read(member)).toEqual(view);
  }
  const missing = body(beforeA, a.id, true) as Partial<ReturnType<typeof body>>;
  delete missing.expectedOwnerId;
  expect((await stack.request("notifications", a, "PATCH", missing)).status).toBe(400);
  expect(await read(a)).toEqual(beforeA);
  const saved = await stack.request("notifications", a, "PATCH", body(beforeA, a.id, true));
  expect(saved.status).toBe(200);
  const enabled = (await saved.json()).data;
  expect(enabled.ownerId).toBe(a.id);
  expect(enabled.enabled).toBe(true);
  expect(enabled.revision).toBe(beforeA.revision + 1);
  expect(await read(b)).toEqual(beforeB);
  // The two accounts can legitimately have equal revisions but different opt-in values.
  const savedB = await stack.request("notifications", b, "PATCH", body(beforeB, b.id, false));
  expect(savedB.status).toBe(200);
  const currentB = (await savedB.json()).data;
  expect(currentB.revision).toBe(enabled.revision);
  const staleOwner = await stack.request("notifications", b, "PATCH", body(enabled, a.id, true));
  expect(staleOwner.status).toBe(401);
  expect(await read(b)).toEqual(currentB);
  const disabled = await stack.request("notifications", a, "PATCH", body(enabled, a.id, false));
  expect(disabled.status).toBe(200);
  expect((await disabled.json()).data.enabled).toBe(false);
  const browser = await chromium.launch(),
    context = await browser.newContext();
  const cookies = (member: typeof a) =>
    member.cookie.split("; ").map((part) => {
      const at = part.indexOf("=");
      return {
        name: part.slice(0, at),
        value: part.slice(at + 1),
        url: stack.origin,
        httpOnly: true,
        sameSite: "Lax" as const,
      };
    });
  let holding = false,
    release!: () => void,
    arrived!: () => void;
  const hold = new Promise<void>((r) => (release = r)),
    entered = new Promise<void>((r) => (arrived = r));
  try {
    await context.addCookies(cookies(a));
    const page = await context.newPage();
    await page.route("**/api/v1/notifications/**", async (route) => {
      if (holding && route.request().method() === "GET") {
        const actual = await route.fetch();
        expect((await actual.json()).data.ownerId).toBe(b.id);
        arrived();
        await hold;
        await route.fulfill({ response: actual });
      } else await route.continue();
    });
    await page.goto(stack.origin + "/workspace/");
    const checkbox = page.getByRole("checkbox", {
      name: "Enable daily email summary",
      exact: true,
    });
    await webExpect(checkbox).toBeVisible();
    await webExpect(checkbox).not.toBeChecked();
    await checkbox.check();
    await context.clearCookies();
    await context.addCookies(cookies(b));
    holding = true;
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await entered;
    await webExpect(checkbox).toHaveCount(0);
    release();
    await webExpect(checkbox).toBeVisible();
    await webExpect(checkbox).not.toBeChecked();
    expect((await read(b)).enabled).toBe(false);
    await checkbox.check();
    await page.getByRole("button", { name: "Save email preferences", exact: true }).click();
    await webExpect(page.locator("#email-reminders").getByRole("status")).toHaveText(
      "Email reminder preferences saved.",
    );
    expect((await read(b)).enabled).toBe(true);
    expect((await read(a)).enabled).toBe(false);
  } finally {
    release();
    arrived();
    await browser.close();
  }
  expect((await stack.request("notifications")).status).toBe(401);
  expect(
    (await stack.request("notifications", undefined, "PATCH", body(beforeB, b.id, true))).status,
  ).toBe(401);
});
