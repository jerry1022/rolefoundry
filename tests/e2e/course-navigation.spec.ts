import { test, expect } from "@playwright/test";

const catalogEnabled = process.env.ROLEFOUNDRY_CATALOG_ENABLED === "true";
test.use({ reducedMotion: "reduce" });

test("demo navigation omits the unavailable public catalog", async ({ page }) => {
  test.skip(catalogEnabled, "Checks the catalog-disabled demo.");
  await page.goto("/learning/");
  await expect(page.locator("#workspace-navigation a[href$='/courses/']")).toHaveCount(0);
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Quick navigation", exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("a[href$='/courses/']")).toHaveCount(0);
});

test("public course navigation works in three languages on desktop and mobile", async ({
  page,
}) => {
  test.skip(!catalogEnabled, "Requires the public catalog route.");
  await page.route("**/api/v1/skills**", (route) =>
    route.fulfill({
      json: {
        data: {
          version: 1,
          createdAt: "2026-12-05T00:00:00Z",
          skills: [],
          aliases: [],
          relations: [],
          trackSkills: [],
        },
      },
    }),
  );
  await page.route("**/api/v1/courses**", (route) =>
    route.fulfill({ json: { data: [], nextCursor: null, revision: 1, dictionaryVersion: 1 } }),
  );
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/learning/");
  const courseLink = page.locator("#workspace-navigation a[href$='/courses/']");
  await expect(courseLink).toHaveAccessibleName("Course resources");
  await courseLink.click();
  await expect(page).toHaveURL(/\/courses\/$/);
  await expect(courseLink).toHaveAttribute("aria-current", "page");
  await expect(page.locator(".breadcrumb strong")).toHaveText("Course resources");
  for (const [language, label, quick, close, open] of [
    ["EN English", "Course resources", "Quick navigation", "Close navigation", "Open navigation"],
    ["中文 繁體中文", "課程資源", "快速導覽", "關閉導覽", "開啟導覽"],
    [
      "日本語 日本語",
      "コース資料",
      "クイックナビゲーション",
      "ナビゲーションを閉じる",
      "ナビゲーションを開く",
    ],
  ]) {
    await page.getByRole("button", { name: language, exact: true }).click();
    await expect(courseLink).toHaveAccessibleName(label);
    await expect(page.locator(".breadcrumb strong")).toHaveText(label);
    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog", { name: quick, exact: true });
    await expect(dialog).toBeVisible();
    await dialog.locator("input[type='search']").fill(label);
    await expect(dialog.getByRole("link")).toHaveCount(1);
    await expect(dialog.getByRole("link", { name: label, exact: true })).toHaveAttribute(
      "href",
      "/courses/",
    );
    await dialog.getByRole("button", { name: close, exact: true }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: open, exact: true }).click();
    await expect(courseLink).toBeVisible();
    await courseLink.click();
    await expect(page.getByRole("button", { name: open, exact: true })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    await expect(courseLink).toHaveAttribute("aria-current", "page");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.setViewportSize({ width: 1280, height: 900 });
  }
});
