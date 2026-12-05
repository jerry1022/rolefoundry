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
it("keeps a real owner's unsaved application note on cancelled replacement and saves only on request", async () => {
  const member = await stack.member(),
    records: { id: string; title: string }[] = [];
  for (let n = 1; n <= 2; n++) {
    const response = await stack.request(
      "applications/external",
      member,
      "POST",
      {
        title: `Authored draft-protection role ${n}`,
        company: "Local test fixture",
        externalUrl: null,
      },
      { "Idempotency-Key": crypto.randomUUID() },
    );
    expect(response.status).toBe(201);
    records.push((await response.json()).data);
  }
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ reducedMotion: "reduce" });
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
      messages: string[] = [];
    page.on("dialog", async (d) => {
      messages.push(d.message());
      await d.dismiss();
    });
    await page.goto(`${stack.origin}/applications/?application=${records[0].id}`);
    const field = page.getByRole("textbox", { name: "Application note", exact: true });
    const draft = "Authored note: prepare an evaluation walkthrough before the next conversation.";
    await field.fill(draft);
    await page.locator(".application-record-choice").filter({ hasText: records[1].title }).click();
    await webExpect(field).toHaveValue(draft);
    await page.locator('.sidebar a[href="/jobs/"]').click();
    await webExpect(field).toHaveValue(draft);
    expect(messages).toHaveLength(2);
    const before = await stack.request(`applications/${records[0].id}`, member);
    expect(before.status).toBe(200);
    expect((await before.json()).data.note).toBe("");
    const saving = page.waitForResponse(
      (response) =>
        response.request().method() === "PATCH" &&
        (response.status() < 300 || response.status() >= 400) &&
        new URL(response.url()).pathname.replace(/\/$/, "") ===
          `/api/v1/applications/${records[0].id}`,
    );
    await page.getByRole("button", { name: "Save application record", exact: true }).click();
    const savedResponse = await saving;
    expect(savedResponse.status()).toBe(200);
    await savedResponse.finished();
    await webExpect(
      page.getByRole("button", { name: "Save application record", exact: true }),
    ).toBeDisabled();
    const saved = await stack.request(`applications/${records[0].id}`, member);
    expect(saved.status).toBe(200);
    const value = (await saved.json()).data;
    expect(value.note).toBe(draft);
    expect(value.stage).toBe("Saved");
    await page.locator(".application-record-choice").filter({ hasText: records[1].title }).click();
    await webExpect(field).toHaveValue("");
    await page.locator(".application-record-choice").filter({ hasText: records[0].title }).click();
    await webExpect(field).toHaveValue(draft);
    expect(messages).toHaveLength(2);
    await page.locator('.sidebar a[href="/jobs/"]').click();
    await webExpect(page).toHaveURL(stack.origin + "/jobs/");
    expect(messages).toHaveLength(2);
  } finally {
    await browser.close();
  }
});
