import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("guests can reach local interview practice from private practice entry pages in three languages", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const writes: string[] = [];
  let warmupDocuments = 0;
  page.on("request", (request) => {
    if (
      request.isNavigationRequest() &&
      request.frame() === page.mainFrame() &&
      new URL(request.url()).pathname === "/warmup/"
    )
      warmupDocuments++;
    if (["POST", "PATCH", "PUT", "DELETE"].includes(request.method())) writes.push(request.url());
  });
  await page.route("**/api/v1/**", (route) =>
    route.fulfill({
      status: 401,
      json: { error: { code: "RF_UNAUTHORIZED", message: "Sign in to continue." } },
    }),
  );
  for (const path of ["/interviews/", "/feedback/"]) {
    await page.goto(path);
    for (const [language, heading] of [
      ["EN English", "Practice without an account"],
      ["中文 繁體中文", "免登入，先練習"],
      ["日本語 日本語", "アカウントなしで練習"],
    ]) {
      await page.getByRole("button", { name: language, exact: true }).click();
      await expect(page.getByRole("region", { name: heading, exact: true })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    }
    await page
      .getByRole("region", { name: "アカウントなしで練習", exact: true })
      .screenshot({ path: testInfo.outputPath(path.replaceAll("/", "") + "-guest-entry.png") });
    await page.getByRole("link", { name: "面接ウォームアップを開く", exact: true }).click();
    await expect(page).toHaveURL(/\/warmup\/$/);
    await expect(
      page.getByRole("heading", { name: "面接ウォームアップ", exact: true }),
    ).toBeVisible();
  }
  expect(writes).toEqual([]);
  expect(warmupDocuments).toBe(2);
});

test("invitation links are public and do not transfer interview context", async ({ page }) => {
  test.skip(process.env.ROLEFOUNDRY_IDENTITY_ENABLED !== "true", "Hosted invitation flow");
  await page.route("**/api/v1/**", (route) =>
    route.fulfill({
      status: 401,
      json: { error: { code: "RF_UNAUTHORIZED", message: "Sign in to continue." } },
    }),
  );
  await page.goto("/interviews/");
  const invitation = page.locator('main a[href="/request-access/"]');
  await expect(invitation).toBeVisible();
  await page.goto("/interviews/sample/");
  await expect(invitation).toHaveAccessibleName("Request workspace access");
  await invitation.click();
  await expect(page).toHaveURL(/\/request-access\/$/);
  await expect(page.getByRole("textbox", { name: "Email address" })).toHaveValue("");
});
