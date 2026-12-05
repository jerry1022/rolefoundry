import { beforeAll, afterAll, it, expect } from "vitest";
import { chromium, expect as webExpect } from "@playwright/test";
import { LocalFixtures, type LocalMember } from "../support/local-fixtures";
let stack: LocalFixtures;
beforeAll(async () => {
  stack = await LocalFixtures.open();
});
afterAll(async () => {
  await stack?.close();
});
it("does not save an old account's career preferences into a newly authenticated account", async () => {
  const a = await stack.member(),
    b = await stack.member(),
    browser = await chromium.launch();
  try {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const add = async (user: LocalMember) => {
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
    await add(a);
    const page = await context.newPage();
    page.setDefaultTimeout(7000);
    await page.goto(stack.origin + "/skills/");
    const save = page.getByRole("button", { name: "Save preferences", exact: true });
    await webExpect(save).toBeEnabled();
    await page
      .getByRole("textbox", { name: "Display name", exact: true })
      .fill("Private career draft from A");
    const before = (await (await stack.request("profile", b)).json()).data;
    await add(b);
    const waiting = page.waitForResponse(
      (r) =>
        r.request().method() === "PATCH" &&
        new URL(r.url()).pathname.replace(/\/$/, "") === "/api/v1/profile" &&
        r.status() !== 308,
    );
    await save.click();
    const result = await waiting;
    const after = (await (await stack.request("profile", b)).json()).data;
    expect({ status: result.status(), after }).toEqual({ status: 401, after: before });
    expect(result.headers()["cache-control"]).toContain("no-store");
    await webExpect(page.getByRole("textbox", { name: "Display name", exact: true })).toHaveCount(
      0,
    );
  } finally {
    await browser.close();
  }
});
it.each(["preferences", "create", "import", "edit", "remove"] as const)(
  "binds %s to the verified rendered owner before any source mutation",
  async (operation) => {
    const a = await stack.member(),
      b = await stack.member();
    const preferences = {
      name: "Local B control",
      track: "Engineering & data",
      workplaces: [],
      weeklyHours: 5,
    };
    const evidence = {
      source: "self-report",
      label: "Authored private claim",
      context: "Observed contribution",
      observedAt: "2026-12-01T00:00:00Z",
      skills: ["python"],
      claimedLevel: 1,
    };
    let id = "",
      revision = 0;
    if (operation === "edit" || operation === "remove") {
      const created = await stack.request("evidence", b, "POST", { expectedRevision: 0, evidence });
      expect(created.status).toBe(201);
      const value = (await created.json()).data;
      id = value.evidence.id;
      revision = value.revision;
    }
    const before = {
      profile: (await (await stack.request("profile", b)).json()).data,
      evidence: await (await stack.request("evidence?limit=20", b)).json(),
    };
    const path =
      operation === "preferences"
        ? "profile"
        : operation === "import"
          ? "profile/import"
          : id
            ? `evidence/${id}`
            : "evidence";
    const method =
      operation === "remove"
        ? "DELETE"
        : operation === "preferences" || operation === "edit"
          ? "PATCH"
          : "POST";
    const body =
      operation === "preferences"
        ? { ...preferences, expectedRevision: revision }
        : operation === "import"
          ? { preferences, skills: ["python"], expectedRevision: revision }
          : operation === "remove"
            ? { expectedVersion: 1, expectedRevision: revision }
            : { expectedRevision: revision, ...(id ? { expectedVersion: 1 } : {}), evidence };
    const denied = await stack.request(path, b, method, body, {
      "X-RoleFoundry-Expected-Owner": a.id,
    });
    expect(denied.status).toBe(401);
    expect(denied.headers.get("cache-control")).toContain("no-store");
    const after = {
      profile: (await (await stack.request("profile", b)).json()).data,
      evidence: await (await stack.request("evidence?limit=20", b)).json(),
    };
    expect(after).toEqual(before);
    const accepted = await stack.request(path, b, method, body, {
      "X-RoleFoundry-Expected-Owner": b.id,
    });
    expect(accepted.status).toBe(operation === "create" || operation === "import" ? 201 : 200);
  },
);
it("exposes matching owner metadata only in private reads and rejects malformed owner headers", async () => {
  const actor = await stack.member();
  const profile = await stack.request("profile", actor),
    evidence = await stack.request("evidence?limit=20", actor);
  expect((await profile.json()).data.ownerId).toBe(actor.id);
  expect((await evidence.json()).ownerId).toBe(actor.id);
  for (const response of [profile, evidence])
    expect(response.headers.get("cache-control")).toContain("no-store");
  const malformed = await stack.request(
    "profile",
    actor,
    "PATCH",
    {},
    { "X-RoleFoundry-Expected-Owner": "invalid" },
  );
  expect(malformed.status).toBe(400);
});
it("binds the actual new-evidence form to the account that supplied its profile", async () => {
  const a = await stack.member(),
    b = await stack.member(),
    browser = await chromium.launch();
  try {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const add = async (user: LocalMember) => {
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
    await add(a);
    const page = await context.newPage();
    await page.goto(stack.origin + "/skills/");
    await page.getByRole("button", { name: "Add claim or reference", exact: true }).click();
    await page
      .getByRole("textbox", { name: "Evidence label", exact: true })
      .fill("Authored claim from A");
    await page
      .getByRole("textbox", { name: "Context", exact: true })
      .fill("A private contribution");
    await page.getByRole("checkbox", { name: "Python", exact: true }).check();
    await add(b);
    const actor = await context.request.get(stack.origin + "/api/v1/profile/");
    expect((await actor.json()).data.ownerId).toBe(b.id);
    const waiting = page.waitForResponse(
      (r) =>
        r.request().method() === "POST" &&
        new URL(r.url()).pathname.replace(/\/$/, "") === "/api/v1/evidence" &&
        r.status() !== 308,
    );
    await page.getByRole("button", { name: "Add evidence", exact: true }).click();
    const response = await waiting;
    expect(response.status()).toBe(401);
    expect((await response.request().allHeaders())["x-rolefoundry-expected-owner"]).toBe(a.id);
    expect((await (await stack.request("evidence?limit=20", b)).json()).data).toEqual([]);
    await webExpect(page.getByRole("textbox", { name: "Evidence label", exact: true })).toHaveCount(
      0,
    );
    await page.getByRole("button", { name: "Reload profile", exact: true }).click();
    await webExpect(page.getByRole("textbox", { name: "Display name", exact: true })).toHaveValue(
      "",
    );
  } finally {
    await browser.close();
  }
});
