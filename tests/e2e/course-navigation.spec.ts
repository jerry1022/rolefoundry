import { test, expect } from "@playwright/test";

const catalogEnabled = process.env.ROLEFOUNDRY_CATALOG_ENABLED === "true";
test.use({ reducedMotion: "reduce" });

test("demo navigation omits the unavailable public catalog", async ({ page }) => {
  test.skip(catalogEnabled, "Checks the catalog-disabled demo.");
  await page.goto("/learning/");
  await expect(page.locator("#workspace-navigation a[href$='/courses/']")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Quick navigation", exact: true }),
  ).toHaveAttribute("aria-keyshortcuts", "Control+K Meta+K");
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
  await expect(courseLink).toHaveAccessibleName("Learning");
  await expect(courseLink).toHaveAttribute("aria-current", "location");
  await expect(page.locator("#workspace-navigation a[href='/learning/']")).toHaveCount(0);
  await courseLink.click();
  await expect(page).toHaveURL(/\/courses\/$/);
  await expect(courseLink).toHaveAttribute("aria-current", "page");
  await expect(page.locator(".breadcrumb strong")).toHaveText("Course resources");
  if (process.env.ROLEFOUNDRY_IDENTITY_ENABLED === "true") {
    await page.getByRole("link", { name: "My learning plan", exact: true }).click();
    await expect(page).toHaveURL(/\/learning\/$/);
    await expect(courseLink).toHaveAttribute("aria-current", "location");
    await page.getByRole("link", { name: "Course resources", exact: true }).click();
    await expect(page).toHaveURL(/\/courses\/$/);
  }
  for (const [language, navLabel, label, quick, close, open] of [
    [
      "EN English",
      "Learning",
      "Course resources",
      "Quick navigation",
      "Close navigation",
      "Open navigation",
    ],
    ["中文 繁體中文", "學習", "課程資源", "快速導覽", "關閉導覽", "開啟導覽"],
    [
      "日本語 日本語",
      "学習",
      "コース資料",
      "クイックナビゲーション",
      "ナビゲーションを閉じる",
      "ナビゲーションを開く",
    ],
  ]) {
    await page.getByRole("button", { name: language, exact: true }).click();
    await expect(courseLink).toHaveAccessibleName(navLabel);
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

test("brings mobile visitors to the filtered catalog while preserving explicit project links", async ({
  page,
}) => {
  test.skip(!catalogEnabled, "Requires the public catalog route.");
  await page.setViewportSize({ width: 320, height: 800 });
  await page.route("**/api/v1/skills**", (route) => route.fulfill({ status: 503 }));
  await page.route("**/api/v1/courses**", (route) =>
    route.fulfill({ json: { data: [], nextCursor: null, revision: 1, dictionaryVersion: 1 } }),
  );
  await page.goto("/courses/?skill=python&jobLocation=Taipei");
  const heading = page.getByRole("heading", { name: "Reviewed course resources", exact: true });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  await expect(page.getByLabel("Course skill filter")).toHaveValue("python");
  await expect(page.getByLabel("Location for job links")).toHaveValue("Taipei");
  await page.goto("/courses/?skill=sql#interview-projects");
  const projects = page.locator("#interview-projects");
  await expect(page.getByLabel("Course skill filter")).toHaveValue("sql");
  await expect(projects).toBeInViewport();
  await expect(heading).not.toBeFocused();
  await page.goto("/courses/");
  const links = page.getByRole("navigation", { name: "Course page shortcuts" });
  await expect(links).toBeInViewport();
  await links.getByRole("link", { name: "Course search" }).click();
  const input = page.locator("#course-search");
  await expect(input).toBeFocused();
  await expect(input).toBeInViewport();
  await links.getByRole("link", { name: "Interview projects" }).click();
  await expect(projects).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
