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
it("keeps a real member's unsaved answer on cancelled navigation, then persists it before leaving", async () => {
  const member = await stack.member();
  const created = await stack.request(
    "interviews",
    member,
    "POST",
    { locale: "en", level: "mid", weeklyHours: 2 },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  expect(created.status).toBe(201);
  const session = (await created.json()).data;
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
    const page = await context.newPage();
    await page.clock.install({ time: new Date("2026-12-05T00:00:00Z") });
    await page.goto(stack.origin + "/interviews/?session=" + session.id);
    const answer = page.getByRole("textbox", { name: "Your answer", exact: true });
    await webExpect(answer).toBeVisible();
    await page.clock.pauseAt(new Date("2026-12-05T00:00:10Z"));
    const text =
      "Local authored answer: I compare retrieval accuracy and latency against held-out cases.";
    await answer.fill(text);
    await webExpect(page.getByText("Unsaved changes", { exact: true })).toBeVisible();
    const messages: string[] = [];
    page.on("dialog", async (dialog) => {
      messages.push(dialog.message());
      await dialog.dismiss();
    });
    const jobs = page.locator('.sidebar a[href="/jobs/"]');
    await jobs.click();
    await webExpect(page).toHaveURL(new RegExp("/interviews/"));
    await webExpect(answer).toHaveValue(text);
    expect(messages).toEqual(["Your latest answers are not saved yet. Leave this page?"]);
    const before = await stack.request(`interviews/${session.id}`, member);
    expect((await before.json()).data.answers).toEqual({});
    await page.clock.runFor(1000);
    await webExpect(page.getByText("All answers saved", { exact: true })).toBeVisible();
    const after = await stack.request(`interviews/${session.id}`, member);
    const saved = (await after.json()).data;
    expect(saved.answers.project).toBe(text);
    await jobs.click();
    await webExpect(page).toHaveURL(stack.origin + "/jobs/");
    expect(messages).toHaveLength(1);

    const finished = await stack.request(`interviews/${session.id}/finish`, member, "POST", {
      expectedRevision: saved.revision,
    });
    expect(finished.status).toBe(200);
    const privateUrl = stack.origin + "/interviews/?session=" + session.id;
    await page.goto(privateUrl);
    const sampleLink = page.getByRole("link", { name: /^View sample feedback/ });
    await webExpect(sampleLink).toHaveAttribute("href", "/interviews/sample/");
    await webExpect(sampleLink).toHaveAttribute("rel", "noopener noreferrer");
    const opened = page.waitForEvent("popup");
    await sampleLink.click();
    const samplePage = await opened;
    await webExpect(
      samplePage.getByRole("heading", { name: "Sample interview feedback" }),
    ).toBeVisible();
    await webExpect(samplePage.getByText(text)).toHaveCount(0);
    expect(await samplePage.evaluate(() => document.referrer)).toBe("");
    await webExpect(page).toHaveURL(privateUrl);
    await webExpect(page.getByText(text, { exact: true })).toBeVisible();
  } finally {
    await browser.close();
  }
});
