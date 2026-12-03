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
