import { beforeAll, afterAll, it, expect } from "vitest";
import { chromium, expect as webExpect } from "@playwright/test";
import { LocalFixtures, type LocalMember } from "../support/local-fixtures";
let stack: LocalFixtures, owner: LocalMember, other: LocalMember;
beforeAll(async () => {
  stack = await LocalFixtures.open();
  owner = await stack.member();
  other = await stack.member();
});
afterAll(async () => {
  await stack?.close();
});
it("rejects saving the rendered account's radar draft after cookies change to another account", async () => {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext();
    const cookies = (user: LocalMember) =>
      user.cookie.split("; ").map((p) => {
        const at = p.indexOf("=");
        return {
          name: p.slice(0, at),
          value: p.slice(at + 1),
          url: stack.origin,
          httpOnly: true,
          sameSite: "Lax" as const,
        };
      });
    await context.addCookies(cookies(owner));
    const page = await context.newPage();
    await page.goto(stack.origin + "/radar/");
    const save = page.getByRole("button", { name: "Save radar preferences", exact: true });
    await webExpect(save).toBeEnabled();
    await page
      .getByRole("textbox", { name: "Search jobs", exact: true })
      .fill("Private draft written by account A");
    const before = await (await stack.request("outcomes/radar", other)).json();
    await context.clearCookies();
    await context.addCookies(cookies(other));
    const waiting = page.waitForResponse(
      (r) =>
        r.request().method() === "PATCH" &&
        new URL(r.url()).pathname.replace(/\/$/, "") === "/api/v1/outcomes/radar" &&
        r.status() !== 308,
    );
    await save.click();
    const response = await waiting;
    const after = await (await stack.request("outcomes/radar", other)).json();
    expect({ status: response.status(), before: before.data, after: after.data }).toEqual({
      status: 401,
      before: before.data,
      after: before.data,
    });
    expect(response.headers()["cache-control"]).toContain("no-store");
    await webExpect(save).toBeDisabled();
    await webExpect(page.getByRole("textbox", { name: "Search jobs", exact: true })).toHaveValue(
      "",
    );
  } finally {
    await browser.close();
  }
});
it.each(["save", "clear", "review"] as const)(
  "checks the rendered owner before %s even when revisions match",
  async (operation) => {
    const { emptyRadarPreferences } = await import("../../src/modules/outcomes/radar");
    const a = await stack.member(),
      b = await stack.member();
    for (const actor of [a, b]) {
      expect(
        (
          await stack.request("outcomes/radar", actor, "PATCH", {
            operation: "save",
            expectedRevision: 0,
            preferences: {
              ...emptyRadarPreferences,
              query: actor === a ? "Private A" : "Private B",
            },
            expectedOwnerId: actor.id,
          })
        ).status,
      ).toBe(200);
    }
    const before = (await (await stack.request("outcomes/radar", b)).json()).data;
    const input = {
      operation,
      expectedRevision: 1,
      ...(operation === "save" ? { preferences: emptyRadarPreferences } : {}),
      expectedOwnerId: a.id,
    };
    const rejected = await stack.request("outcomes/radar", b, "PATCH", input);
    expect(rejected.status).toBe(401);
    expect(rejected.headers.get("cache-control")).toContain("no-store");
    expect((await (await stack.request("outcomes/radar", b)).json()).data).toEqual(before);
    const accepted = await stack.request("outcomes/radar", a, "PATCH", input);
    expect(accepted.status).toBe(200);
    expect((await accepted.json()).data).toMatchObject({ ownerId: a.id, revision: 2 });
  },
);
it("does not restore an older private read after an account-changing save is denied", async () => {
  const browser = await chromium.launch();
  let release: (() => void) | undefined;
  try {
    const context = await browser.newContext();
    const addOwner = async (user: LocalMember) => {
      await context.clearCookies();
      await context.addCookies(
        user.cookie.split("; ").map((p) => {
          const at = p.indexOf("=");
          return {
            name: p.slice(0, at),
            value: p.slice(at + 1),
            url: stack.origin,
            httpOnly: true,
            sameSite: "Lax" as const,
          };
        }),
      );
    };
    await addOwner(owner);
    const page = await context.newPage();
    await page.goto(stack.origin + "/radar/");
    const save = page.getByRole("button", { name: "Save radar preferences", exact: true });
    await webExpect(save).toBeEnabled();
    await page.route("**/api/v1/outcomes/radar/**", async (route) => {
      if (route.request().method() !== "GET") return route.continue();
      const response = await route.fetch();
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      await route.fulfill({ response });
    });
    await page.getByRole("button", { name: "Refresh radar", exact: true }).click();
    await webExpect.poll(() => typeof release).toBe("function");
    await page
      .getByRole("textbox", { name: "Search jobs", exact: true })
      .fill("Private A pending read");
    await addOwner(other);
    const denied = page.waitForResponse(
      (r) => r.request().method() === "PATCH" && r.status() === 401,
    );
    await save.click();
    await denied;
    await webExpect(save).toBeDisabled();
    const delivered = page.waitForResponse(
      (r) =>
        r.request().method() === "GET" && new URL(r.url()).pathname.includes("/outcomes/radar"),
    );
    release!();
    await delivered;
    await page
      .getByRole("textbox", { name: "Search jobs", exact: true })
      .fill("New anonymous draft");
    await webExpect(save).toBeDisabled();
    await webExpect(page.getByRole("textbox", { name: "Search jobs", exact: true })).toHaveValue(
      "New anonymous draft",
    );
  } finally {
    release?.();
    await browser.close();
  }
});
