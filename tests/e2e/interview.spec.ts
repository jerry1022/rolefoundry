import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("interview preview is honest and command navigation is keyboard accessible", async ({
  page,
}) => {
  await page.goto("/interviews/");
  await expect(page.getByRole("heading", { name: "Mock interview", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Start practice", exact: true })).toBeDisabled();
  await expect(
    page.getByText("This preview does not save answers or generate a report.", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Quick navigation", exact: true }),
  ).toHaveAttribute("aria-keyshortcuts", "Control+K Meta+K");
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Quick navigation" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("searchbox").fill("resume");
  await expect(dialog.getByRole("link")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  const audit = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(audit.violations).toEqual([]);
});
