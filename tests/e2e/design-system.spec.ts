import { test, expect } from "@playwright/test";
for (const viewport of [
  { width: 1440, height: 960 },
  { width: 390, height: 844 },
]) {
  test(`AI workspace stays usable at ${viewport.width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.goto("/interviews/");
    for (const theme of ["Light", "Dark"]) {
      await page.getByRole("button", { name: `${theme} theme`, exact: true }).click();
      await expect(
        page.getByRole("heading", { name: "Mock interview", exact: true }),
      ).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await page.screenshot({
        path: testInfo.outputPath(`workspace-${viewport.width}-${theme.toLowerCase()}.png`),
        fullPage: true,
      });
    }
    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog", { name: "Quick navigation" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("searchbox").fill("resume");
    await dialog.getByRole("link").click();
    await expect(page).toHaveURL(/\/resume\/$/);
  });
}

test("quick navigation stays available until the requested route commits", async ({ page }) => {
  let release!: () => void, entered!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const requested = new Promise<void>((resolve) => {
    entered = resolve;
  });
  await page.route("**/resume/**", async (route) => {
    entered();
    await gate;
    await route.continue();
  });
  try {
    await page.goto("/interviews/");
    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog", { name: "Quick navigation", exact: true });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("searchbox").fill("resume");
    await dialog.getByRole("link").click();
    await requested;
    await expect(dialog).toBeVisible();
    await expect(page).toHaveURL(/\/interviews\/$/);
    release();
    await expect(page).toHaveURL(/\/resume\/$/);
    await expect(dialog).not.toBeVisible();
  } finally {
    release();
  }
});
