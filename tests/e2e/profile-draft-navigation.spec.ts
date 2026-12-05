import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { profileDraftFixture, ownerB } from "../support/profile-draft-fixture";
test.skip(
  process.env.ROLEFOUNDRY_IDENTITY_ENABLED !== "true",
  "Connected UI with local fixture transports only.",
);
test.use({ reducedMotion: "reduce" });
const name = (page: Page) => page.getByRole("textbox", { name: "Display name", exact: true });
const context = (page: Page) => page.getByRole("textbox", { name: "Context", exact: true });
const card = (page: Page, label: string) =>
  page
    .locator(".profile-evidence-card")
    .filter({ has: page.getByRole("heading", { name: label, exact: true }) });
const dictionary = (page: Page) => page.locator('.notice a[href="/dictionary/"]');
const blocked = (page: Page) =>
  page.evaluate(() => {
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });
function dialogs(page: Page) {
  const state = { accept: false, messages: [] as string[] };
  page.on("dialog", async (d) => {
    state.messages.push(d.message());
    await (state.accept ? d.accept() : d.dismiss());
  });
  return state;
}
test("reverted text and reordered checkbox selections are pristine and internal links preserve cancelled edits", async ({
  page,
}) => {
  const state = await profileDraftFixture(page),
    prompt = dialogs(page);
  await page.goto("/skills/");
  await expect(name(page)).toHaveValue("Stored name");
  expect(await blocked(page)).toBe(false);
  await name(page).fill("Private draft");
  expect(await blocked(page)).toBe(true);
  await dictionary(page).click();
  expect(prompt.messages).toEqual(["You have unsaved profile changes. Leave this page?"]);
  await expect(name(page)).toHaveValue("Private draft");
  await name(page).fill("Stored name");
  await page.getByRole("checkbox", { name: "Remote", exact: true }).uncheck();
  expect(await blocked(page)).toBe(true);
  await page.getByRole("checkbox", { name: "Remote", exact: true }).check();
  expect(await blocked(page)).toBe(false);
  await dictionary(page).click();
  await expect(page).toHaveURL(/\/dictionary\/?$/);
  expect(prompt.messages).toHaveLength(1);
  expect(state.writes).toEqual([]);
});
test("keyboard quick navigation keeps a cancelled private draft", async ({ page }) => {
  const state = await profileDraftFixture(page),
    prompt = dialogs(page);
  await page.goto("/skills/");
  await name(page).fill("Keyboard draft");
  await page.keyboard.press("Control+k");
  const menu = page.getByRole("dialog", { name: "Quick navigation" });
  await menu.getByRole("searchbox").fill("Discover");
  const link = menu.locator('a[href="/jobs/"]');
  await link.focus();
  const prompting = page.waitForEvent("dialog");
  await page.keyboard.press("Enter");
  expect((await prompting).message()).toBe("You have unsaved profile changes. Leave this page?");
  expect(prompt.messages).toHaveLength(1);
  await expect(name(page)).toHaveValue("Keyboard draft");
  await expect(page).toHaveURL(/\/skills\/?$/);
  await expect(menu).toBeVisible();
  await menu.getByRole("button", { name: "Close navigation", exact: true }).click();
  await expect(menu).not.toBeVisible();
  expect(state.writes).toEqual([]);
});
test("switching and cancelling evidence asks before discarding only the affected form", async ({
  page,
}) => {
  const state = await profileDraftFixture(page),
    prompt = dialogs(page);
  await page.goto("/skills/");
  await card(page, "First example")
    .getByRole("button", { name: "Edit evidence", exact: true })
    .click();
  await context(page).fill("First private edit");
  await card(page, "First example")
    .getByRole("button", { name: "Edit evidence", exact: true })
    .click();
  expect(prompt.messages).toEqual([]);
  await card(page, "Second example")
    .getByRole("button", { name: "Edit evidence", exact: true })
    .click();
  expect(prompt.messages).toEqual(["Discard unsaved changes in Capability evidence?"]);
  await expect(context(page)).toHaveValue("First private edit");
  prompt.accept = true;
  await card(page, "Second example")
    .getByRole("button", { name: "Edit evidence", exact: true })
    .click();
  await expect(page.getByRole("textbox", { name: "Evidence label", exact: true })).toHaveValue(
    "Second example",
  );
  expect(await blocked(page)).toBe(false);
  await context(page).fill("Second private edit");
  prompt.accept = false;
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(context(page)).toHaveValue("Second private edit");
  prompt.accept = true;
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(context(page)).toHaveCount(0);
  expect(await blocked(page)).toBe(false);
  expect(state.writes).toEqual([]);
});
test("hidden inactive evidence fields remain guarded until explicitly discarded", async ({
  page,
}) => {
  const state = await profileDraftFixture(page),
    prompt = dialogs(page);
  await page.goto("/skills/");
  await page.getByRole("button", { name: "Add claim or reference", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Evidence type", exact: true })
    .selectOption("portfolio-reference");
  await page
    .getByRole("textbox", { name: "Portfolio URL", exact: true })
    .fill("https://private.test.invalid/authored");
  await page
    .getByRole("combobox", { name: "Evidence type", exact: true })
    .selectOption("self-report");
  expect(await blocked(page)).toBe(true);
  prompt.accept = true;
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  expect(await blocked(page)).toBe(false);
  expect(state.writes).toEqual([]);
});
test("saving preferences preserves an unrelated evidence draft and clears only the saved guard", async ({
  page,
}) => {
  const state = await profileDraftFixture(page),
    prompt = dialogs(page);
  await page.goto("/skills/");
  await name(page).fill("Explicit preference");
  await card(page, "First example")
    .getByRole("button", { name: "Edit evidence", exact: true })
    .click();
  await context(page).fill("Evidence still unsaved");
  await page.getByRole("button", { name: "Save preferences", exact: true }).click();
  await expect.poll(() => state.revision).toBe(2);
  await expect(page.getByRole("button", { name: "Save preferences", exact: true })).toBeEnabled();
  await expect(context(page)).toHaveValue("Evidence still unsaved");
  expect(state.records[0].context).toBe("Stored context");
  await dictionary(page).click();
  expect(prompt.messages).toHaveLength(1);
  await context(page).fill("Stored context");
  expect(await blocked(page)).toBe(false);
  await dictionary(page).click();
  await expect(page).toHaveURL(/\/dictionary\/?$/);
  expect(prompt.messages).toHaveLength(1);
  expect(state.writes).toHaveLength(1);
});
test("saving evidence keeps a preference draft and explicit reload must confirm its discard", async ({
  page,
}) => {
  const state = await profileDraftFixture(page),
    prompt = dialogs(page);
  await page.goto("/skills/");
  await name(page).fill("Preference remains private");
  await card(page, "First example")
    .getByRole("button", { name: "Edit evidence", exact: true })
    .click();
  await context(page).fill("Explicit evidence update");
  await page.getByRole("button", { name: "Save evidence version", exact: true }).click();
  await expect(context(page)).toHaveCount(0);
  await expect(name(page)).toHaveValue("Preference remains private");
  expect(state.preferences.name).toBe("Stored name");
  expect(state.records[0].context).toBe("Explicit evidence update");
  expect(await blocked(page)).toBe(true);
  await page.getByRole("button", { name: "Save preferences", exact: true }).click();
  await expect(page.locator('.notice[role="alert"]')).toBeVisible();
  await page.getByRole("button", { name: "Reload profile", exact: true }).click();
  expect(prompt.messages).toEqual(["Discard unsaved changes in My skill profile?"]);
  await expect(name(page)).toHaveValue("Preference remains private");
  prompt.accept = true;
  await page.getByRole("button", { name: "Reload profile", exact: true }).click();
  await expect(name(page)).toHaveValue("Stored name");
  expect(await blocked(page)).toBe(false);
});
test("deleting a different record keeps the active draft; deleting its source closes only that editor", async ({
  page,
}) => {
  const state = await profileDraftFixture(page),
    prompt = dialogs(page);
  await page.goto("/skills/");
  await card(page, "First example")
    .getByRole("button", { name: "Edit evidence", exact: true })
    .click();
  await context(page).fill("Keep the first draft");
  await card(page, "Second example")
    .getByRole("button", { name: "Delete evidence", exact: true })
    .click();
  await card(page, "Second example")
    .getByRole("button", { name: "Confirm deletion", exact: true })
    .click();
  await expect(card(page, "Second example")).toHaveCount(0);
  await expect(context(page)).toHaveValue("Keep the first draft");
  expect(await blocked(page)).toBe(true);
  await card(page, "First example")
    .getByRole("button", { name: "Delete evidence", exact: true })
    .click();
  await card(page, "First example")
    .getByRole("button", { name: "Confirm deletion", exact: true })
    .click();
  await expect(context(page)).toHaveCount(0);
  expect(await blocked(page)).toBe(false);
  expect(prompt.messages).toEqual([]);
  expect(state.writes.map((w) => w.method)).toEqual(["DELETE", "DELETE"]);
});
test("failed saves retain protection, while verified access loss removes old draft guards", async ({
  page,
}) => {
  const state = await profileDraftFixture(page),
    prompt = dialogs(page);
  await page.goto("/skills/");
  await name(page).fill("Private A draft");
  state.failSave = true;
  await page.getByRole("button", { name: "Save preferences", exact: true }).click();
  await expect(page.locator('.notice[role="alert"]')).toBeVisible();
  await expect(name(page)).toHaveValue("Private A draft");
  expect(await blocked(page)).toBe(true);
  state.denied = true;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(name(page)).toHaveCount(0);
  expect(await blocked(page)).toBe(false);
  state.denied = false;
  state.failSave = false;
  state.owner = ownerB;
  await page.getByRole("button", { name: "Reload profile", exact: true }).click();
  await expect(name(page)).toHaveValue("Stored name");
  expect(await blocked(page)).toBe(false);
  expect(prompt.messages).toEqual([]);
});
test("reviewed demo import confirms preference replacement without dropping evidence work", async ({
  page,
}) => {
  const state = await profileDraftFixture(page),
    prompt = dialogs(page);
  state.revision = 0;
  state.records = [];
  await page.goto("/skills/");
  await expect(name(page)).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("rolefoundry.workspace.v1")))
    .not.toBeNull();
  await page.evaluate(() => {
    const key = "rolefoundry.workspace.v1",
      demo = JSON.parse(localStorage.getItem(key)!);
    demo.name = "Reviewed demo name";
    demo.knownSkills = ["python"];
    localStorage.setItem(key, JSON.stringify(demo));
  });
  await name(page).fill("Unsubmitted preference");
  await page.getByRole("button", { name: "Add claim or reference", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Evidence label", exact: true })
    .fill("Keep evidence draft");
  await page.getByRole("button", { name: "Preview demo import", exact: true }).click();
  await page
    .getByRole("checkbox", {
      name: "I approve uploading these preferences and self-reported skills to my account.",
      exact: true,
    })
    .check();
  await page.getByRole("button", { name: "Import reviewed data", exact: true }).click();
  expect(prompt.messages).toEqual(["Discard unsaved changes in Career preferences?"]);
  expect(state.writes).toEqual([]);
  prompt.accept = true;
  await page.getByRole("button", { name: "Import reviewed data", exact: true }).click();
  await expect(name(page)).toHaveValue("Reviewed demo name");
  await expect(page.getByRole("textbox", { name: "Evidence label", exact: true })).toHaveValue(
    "Keep evidence draft",
  );
  expect(await blocked(page)).toBe(true);
  expect(state.writes).toHaveLength(1);
});
test("localized dirty-state checks remain accessible without persisting authored text", async ({
  page,
}) => {
  const state = await profileDraftFixture(page),
    prompt = dialogs(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/skills/");
  await name(page).fill("Private authored draft 137");
  for (const [language, message, themes] of [
    [
      "EN English",
      "You have unsaved profile changes. Leave this page?",
      ["Light theme", "Dark theme"],
    ],
    ["中文 繁體中文", "還有未儲存的個人資料變更。確定離開此頁？", ["淺色主題", "深色主題"]],
    [
      "日本語 日本語",
      "プロフィールに未保存の変更があります。このページを離れますか？",
      ["ライトテーマ", "ダークテーマ"],
    ],
  ] as const) {
    await page.getByRole("button", { name: language, exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute(
      "lang",
      language.startsWith("EN") ? "en" : language.startsWith("中文") ? "zh-TW" : "ja",
    );
    await dictionary(page).click();
    expect(prompt.messages.at(-1)).toBe(message);
    expect(await blocked(page)).toBe(true);
    for (const theme of themes) {
      await page.getByRole("button", { name: theme, exact: true }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    }
  }
  expect(await page.evaluate(() => Object.values(localStorage).join("\n"))).not.toContain(
    "Private authored draft 137",
  );
  expect(state.writes).toEqual([]);
});
test("pristine preferences adopt the new base revision after an evidence save", async ({
  page,
}) => {
  const state = await profileDraftFixture(page);
  dialogs(page);
  await page.goto("/skills/");
  await card(page, "First example")
    .getByRole("button", { name: "Edit evidence", exact: true })
    .click();
  await context(page).fill("Explicit evidence");
  await page.getByRole("button", { name: "Save evidence version", exact: true }).click();
  await expect(context(page)).toHaveCount(0);
  expect(await blocked(page)).toBe(false);
  await name(page).fill("Authored after the evidence save");
  await page.getByRole("button", { name: "Save preferences", exact: true }).click();
  await expect.poll(() => state.preferences.name).toBe("Authored after the evidence save");
  expect(state.writes.map((w) => w.body.expectedRevision)).toEqual([1, 2]);
  await expect(page.getByRole("button", { name: "Save preferences", exact: true })).toBeEnabled();
  expect(await blocked(page)).toBe(false);
});
test("a failed confirmed reload retains both drafts until a verified snapshot arrives", async ({
  page,
}) => {
  const state = await profileDraftFixture(page),
    prompt = dialogs(page);
  await page.goto("/skills/");
  await name(page).fill("Retained preference");
  await card(page, "First example")
    .getByRole("button", { name: "Edit evidence", exact: true })
    .click();
  await context(page).fill("Retained evidence");
  state.failSave = true;
  await page.getByRole("button", { name: "Save preferences", exact: true }).click();
  await expect(page.locator('.notice[role="alert"]')).toBeVisible();
  state.failRead = true;
  prompt.accept = true;
  await page.getByRole("button", { name: "Reload profile", exact: true }).click();
  await expect(page.getByRole("button", { name: "Reload profile", exact: true })).toBeEnabled();
  await expect(name(page)).toHaveValue("Retained preference");
  await expect(context(page)).toHaveValue("Retained evidence");
  expect(await blocked(page)).toBe(true);
  state.failRead = false;
  await page.getByRole("button", { name: "Reload profile", exact: true }).click();
  await expect(name(page)).toHaveValue("Stored name");
  await expect(context(page)).toHaveCount(0);
  expect(await blocked(page)).toBe(false);
  expect(state.writes).toHaveLength(1);
  expect(prompt.messages).toEqual([
    "Discard unsaved changes in My skill profile?",
    "Discard unsaved changes in My skill profile?",
  ]);
});
