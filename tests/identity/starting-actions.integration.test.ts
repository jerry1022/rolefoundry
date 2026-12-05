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
it("gives a newly verified member useful next steps without creating activity", async () => {
  const member = await stack.member(),
    browser = await chromium.launch(),
    context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
  try {
    await context.addCookies(
      member.cookie.split("; ").map((part) => {
        const at = part.indexOf("=");
        return {
          name: part.slice(0, at),
          value: part.slice(at + 1),
          url: stack.origin,
          httpOnly: true,
          sameSite: "Lax" as const,
        };
      }),
    );
    const page = await context.newPage(),
      writes: string[] = [];
    page.on("request", (r) => {
      if (["POST", "PUT", "PATCH", "DELETE"].includes(r.method()))
        writes.push(new URL(r.url()).pathname);
    });
    await page.goto(stack.origin + "/workspace/");
    const actions = page.getByRole("region", { name: "Today's three actions", exact: true });
    await webExpect(actions.locator("ol a")).toHaveText([
      "Choose one target role",
      "Add one work example",
      "Start a practice interview",
    ]);
    // Exercise the served destinations: a matching href assertion cannot catch a 404.
    for (const href of await actions
      .locator("ol a")
      .evaluateAll((links) => links.map((link) => link.getAttribute("href")!))) {
      const destination = await context.request.get(stack.origin + href);
      expect(destination.status()).toBe(200);
    }
    await actions.getByLabel("Available time today", { exact: true }).selectOption("15");
    await webExpect(actions.locator("ol li")).toHaveCount(2);
    await actions.getByRole("link", { name: "Add one work example", exact: true }).click();
    await webExpect(page).toHaveURL(stack.origin + "/skills/");
    await webExpect(
      page.getByRole("heading", { name: "Claims, context and evidence.", exact: true }),
    ).toBeVisible();
    await webExpect(
      page.getByRole("button", { name: "Add claim or reference", exact: true }),
    ).toBeEnabled();
    for (const path of ["applications", "evidence", "learning-plans"]) {
      const r = await stack.request(path, member);
      expect(r.status).toBe(200);
      const value = await r.json();
      expect(value.ownerId).toBe(member.id);
      expect(value.data).toEqual([]);
    }
    const interviews = await stack.request("interviews", member);
    expect((await interviews.json()).data.sessions).toEqual([]);
    const daily = await stack.request("outcomes/daily", member);
    const activity = (await daily.json()).data;
    expect(activity.packets).toEqual([]);
    expect(activity.projects).toEqual([]);
    expect(activity.feedback).toEqual([]);
    expect(writes).toEqual([]);
  } finally {
    await browser.close();
  }
});
