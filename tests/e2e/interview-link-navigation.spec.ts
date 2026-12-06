import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

test.use({ reducedMotion: "reduce" });
test.skip(process.env.ROLEFOUNDRY_IDENTITY_ENABLED !== "true", "Requires connected interview UI.");
const draft = "A concrete answer I would not want to lose.";
const warning = "Your latest answers are not saved yet. Leave this page?";
const nav = (page: Page, href: string) => page.locator(`.sidebar a[href="${href}"]`);
async function setup(page: Page) {
  const session = {
    id: "00000000-0000-4000-8000-000000000001",
    locale: "en",
    level: "mid",
    weekly_hours: 2,
    revision: 1,
    state: "active",
    answers: {} as Record<string, string>,
    report: null,
    error_code: null,
    attempts: 0,
    retake_of: null,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    lease_until: null,
  };
  const state = {
    owner: "00000000-0000-4000-8000-0000000000a1",
    sessions: [session],
    saves: 0,
    conflict: false,
  };
  await page.route("**/api/v1/interviews**", async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname;
    if (req.method() === "PATCH") {
      state.saves++;
      if (state.conflict) {
        await route.fulfill({
          status: 409,
          json: {
            error: {
              code: "RF_CONFLICT",
              message: "The resource has changed. Please refresh and try again.",
            },
          },
        });
        return;
      }
      const input = req.postDataJSON();
      expect(input.expectedRevision).toBe(session.revision);
      session.answers = input.answers;
      session.revision++;
    }
    const list = req.method() === "GET" && !path.includes(session.id);
    await route.fulfill({
      json: {
        data: list
          ? {
              ownerId: state.owner,
              sessions: state.sessions,
              reportEnabled: false,
              coachingEnabled: true,
              recipients: [],
            }
          : session,
      },
    });
  });
  await page.clock.install({ time: new Date("2026-12-05T00:00:00Z") });
  await page.goto("/interviews/");
  await page.getByRole("button", { name: "AI application engineering", exact: false }).click();
  await page.clock.pauseAt(new Date("2026-12-05T00:00:10Z"));
  await page.getByRole("textbox", { name: "Your answer", exact: true }).fill(draft);
  await expect(page.getByText("Unsaved changes", { exact: true })).toBeVisible();
  return state;
}

test("cancelling translated navigation keeps the answer, which can then autosave before leaving", async ({
  page,
}) => {
  const state = await setup(page),
    messages: string[] = [];
  page.on("dialog", async (dialog) => {
    expect(dialog.type()).toBe("confirm");
    messages.push(dialog.message());
    await dialog.dismiss();
  });
  for (const [language, message] of [
    ["EN English", warning],
    ["中文 繁體中文", "最新的回答尚未儲存完成。仍要離開此頁嗎？"],
    ["日本語 日本語", "最新の回答はまだ保存されていません。このページを離れますか？"],
  ]) {
    await page.getByRole("button", { name: language, exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute(
      "lang",
      language.startsWith("EN") ? "en" : language.startsWith("中文") ? "zh-TW" : "ja",
    );
    await nav(page, "/jobs/").click();
    await expect(page).toHaveURL(/\/interviews\//);
    await expect(page.locator("#interview-answer")).toHaveValue(draft);
    expect(messages.at(-1)).toBe(message);
  }
  expect(messages).toHaveLength(3);
  expect(state.saves).toBe(0);
  await page.getByRole("button", { name: "EN English", exact: true }).click();
  await page.clock.runFor(1000);
  await expect(page.getByText("All answers saved", { exact: true })).toBeVisible();
  expect(state.sessions[0].answers.project).toBe(draft);
  await nav(page, "/jobs/").click();
  await expect(page).toHaveURL(/\/jobs\//);
  expect(messages).toHaveLength(3);
});

test("explicitly leaving discards the view and removes its navigation check", async ({ page }) => {
  const state = await setup(page),
    messages: string[] = [];
  page.on("dialog", async (dialog) => {
    messages.push(dialog.message());
    await dialog.accept();
  });
  await nav(page, "/jobs/").click();
  await expect(page).toHaveURL(/\/jobs\//);
  await page.getByRole("button", { name: "Skills & learning", exact: true }).click();
  await nav(page, "/skills/").click();
  await expect(page).toHaveURL(/\/skills\//);
  expect(messages).toEqual([warning]);
  expect(state.saves).toBe(0);
});

test("same-page links and modified clicks do not ask to discard this page", async ({ page }) => {
  await setup(page);
  const messages: string[] = [];
  page.on("dialog", async (dialog) => {
    messages.push(dialog.message());
    await dialog.dismiss();
  });
  await nav(page, "/interviews/").click();
  await nav(page, "/jobs/").click({ modifiers: ["ControlOrMeta"] });
  await expect(page).toHaveURL(/\/interviews\//);
  await expect(page.locator("#interview-answer")).toHaveValue(draft);
  expect(messages).toEqual([]);
});

test("a conflicting autosave stays recoverable after cancelling a link", async ({ page }) => {
  const state = await setup(page);
  state.conflict = true;
  await page.clock.runFor(1000);
  await expect(
    page.getByRole("button", { name: "Download unsaved answers", exact: true }),
  ).toBeVisible();
  const messages: string[] = [];
  page.on("dialog", async (dialog) => {
    messages.push(dialog.message());
    await dialog.dismiss();
  });
  await nav(page, "/jobs/").click();
  await expect(page).toHaveURL(/\/interviews\//);
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download unsaved answers", exact: true }).click();
  const download = await downloadPromise;
  expect(JSON.parse(await readFile((await download.path())!, "utf8")).answers.project).toBe(draft);
  expect(messages).toEqual([warning]);
  expect(state.saves).toBe(1);
});

test("the interview's own account link also checks unsaved answers", async ({ page }) => {
  await setup(page);
  const messages: string[] = [];
  page.on("dialog", async (dialog) => {
    messages.push(dialog.message());
    await dialog.dismiss();
  });
  await page
    .getByRole("link", { name: "Review interview consent and allowance", exact: true })
    .click();
  await expect(page).toHaveURL(/\/interviews\//);
  expect(messages).toEqual([warning]);
});

test("owner invalidation does not retain an old owner's navigation check", async ({ page }) => {
  const state = await setup(page);
  state.owner = "00000000-0000-4000-8000-0000000000b2";
  state.sessions = [];
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.locator("#interview-answer")).toHaveCount(0);
  const messages: string[] = [];
  page.on("dialog", async (dialog) => {
    messages.push(dialog.message());
    await dialog.dismiss();
  });
  await nav(page, "/jobs/").click();
  await expect(page).toHaveURL(/\/jobs\//);
  expect(messages).toEqual([]);
  expect(state.saves).toBe(0);
});

test("mobile sidebar cancellation returns to the draft", async ({ page }) => {
  await setup(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Open navigation", exact: true }).click();
  page.once("dialog", (dialog) => dialog.dismiss());
  await nav(page, "/jobs/").click();
  await expect(page).toHaveURL(/\/interviews\//);
  await expect(page.locator("#interview-answer")).toHaveValue(draft);
  await expect(page.locator(".mobile-menu")).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Open navigation", exact: true })).toBeVisible();
});
