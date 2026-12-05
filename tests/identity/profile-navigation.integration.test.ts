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
it.each(["preferences", "evidence"] as const)(
  "keeps the real member's unsaved %s when leaving is cancelled",
  async (kind) => {
    const member = await stack.member(),
      browser = await chromium.launch();
    try {
      const context = await browser.newContext({ reducedMotion: "reduce" });
      await context.addCookies(
        member.cookie.split("; ").map((p) => {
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
      const page = await context.newPage();
      await page.goto(stack.origin + "/skills/");
      if (kind === "evidence")
        await page.getByRole("button", { name: "Add claim or reference", exact: true }).click();
      const input = page.getByRole("textbox", {
        name: kind === "preferences" ? "Display name" : "Evidence label",
        exact: true,
      });
      const text = "Authored private draft not yet saved";
      await input.fill(text);
      const prompts: string[] = [];
      page.once("dialog", async (d) => {
        prompts.push(d.message());
        await d.dismiss();
      });
      const outcome = Promise.race([
        page.waitForEvent("dialog").then(() => "prompt"),
        page.waitForURL(/\/jobs\/?$/).then(() => "left"),
      ]);
      await page.locator('.sidebar a[href="/jobs/"]').click();
      const result = await outcome;
      const stored = (await (await stack.request("profile", member)).json()).data;
      const evidence = await (await stack.request("evidence?limit=20", member)).json();
      expect({ result, prompts, savedName: stored.name, records: evidence.data.length }).toEqual({
        result: "prompt",
        prompts: ["You have unsaved profile changes. Leave this page?"],
        savedName: "",
        records: 0,
      });
      await webExpect(page).toHaveURL(/\/skills\/?$/);
      await webExpect(input).toHaveValue(text);
      page.once("dialog", async (d) => {
        prompts.push(d.message());
        await d.accept();
      });
      await page.locator('.sidebar a[href="/jobs/"]').click();
      await webExpect(page).toHaveURL(/\/jobs\/?$/);
      expect(prompts).toHaveLength(2);
      expect((await (await stack.request("profile", member)).json()).data.name).toBe("");
      expect((await (await stack.request("evidence?limit=20", member)).json()).data).toEqual([]);
    } finally {
      await browser.close();
    }
  },
);

it.each(["preferences", "evidence"] as const)(
  "clears only explicitly saved %s before genuine owner navigation",
  async (kind) => {
    const member = await stack.member(),
      browser = await chromium.launch();
    try {
      const context = await browser.newContext({ reducedMotion: "reduce" });
      await context.addCookies(
        member.cookie.split("; ").map((p) => {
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
      const page = await context.newPage(),
        prompts: string[] = [];
      page.on("dialog", async (d) => {
        prompts.push(d.message());
        await d.dismiss();
      });
      await page.goto(stack.origin + "/skills/");
      const text = "Explicitly saved local navigation work";
      if (kind === "evidence") {
        await page.getByRole("button", { name: "Add claim or reference", exact: true }).click();
        await page.getByRole("textbox", { name: "Evidence label", exact: true }).fill(text);
        await page.getByRole("checkbox", { name: "Python", exact: true }).check();
      } else await page.getByRole("textbox", { name: "Display name", exact: true }).fill(text);
      const saving = page.waitForResponse(
        (r) =>
          r.request().method() === (kind === "preferences" ? "PATCH" : "POST") &&
          new URL(r.url()).pathname.replace(/\/$/, "") ===
            `/api/v1/${kind === "preferences" ? "profile" : "evidence"}` &&
          r.status() !== 308,
      );
      await page
        .getByRole("button", {
          name: kind === "preferences" ? "Save preferences" : "Add evidence",
          exact: true,
        })
        .click();
      expect((await saving).status()).toBe(kind === "preferences" ? 200 : 201);
      await webExpect(
        page.getByRole("button", { name: "Save preferences", exact: true }),
      ).toBeEnabled();
      await page.locator('.sidebar a[href="/jobs/"]').click();
      await webExpect(page).toHaveURL(/\/jobs\/?$/);
      expect(prompts).toEqual([]);
      if (kind === "preferences")
        expect((await (await stack.request("profile", member)).json()).data.name).toBe(text);
      else
        expect((await (await stack.request("evidence?limit=20", member)).json()).data).toEqual([
          expect.objectContaining({ label: text, source: "self-report" }),
        ]);
    } finally {
      await browser.close();
    }
  },
);
