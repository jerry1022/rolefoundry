import { expect, test } from "@playwright/test";

test("desktop navigation keeps common tasks visible and expands the current section", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/jobs/");
  const sidebar = page.getByRole("navigation", { name: "Main navigation" });
  const skills = sidebar.getByRole("button", { name: "Skills & learning" });
  const portfolio = sidebar.getByRole("button", { name: "Resume & portfolio" });
  const tools = sidebar.getByRole("button", { name: "Site & tools" });

  await expect(sidebar.getByRole("link", { name: "Discover roles" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(sidebar.getByRole("link", { name: "Applications", exact: true })).toBeVisible();
  await expect(sidebar.getByRole("link", { name: "Mock interview", exact: true })).toBeVisible();
  await expect(skills).toHaveAttribute("aria-expanded", "false");
  await expect(tools).toHaveAttribute("aria-expanded", "false");
  await expect(sidebar.getByRole("link", { name: "Personal job radar" })).toBeVisible();
  await expect(sidebar.getByRole("link", { name: "Application preparation" })).toHaveCount(0);
  await expect(sidebar.getByRole("link", { name: "Interview warm-up" })).toHaveCount(0);

  const applicationPages = sidebar.getByRole("button", { name: "Pages for Applications" });
  await applicationPages.focus();
  await page.keyboard.press("Enter");
  await expect(applicationPages).toHaveAttribute("aria-expanded", "true");
  await expect(page).toHaveURL(/\/jobs\/$/);
  await expect(sidebar.getByRole("link", { name: "Application preparation" })).toBeVisible();
  await expect(sidebar.getByRole("link", { name: "Personal job radar" })).toHaveCount(0);

  await portfolio.click();
  await expect(sidebar.getByRole("link", { name: "Personal job radar" })).toHaveCount(0);
  await sidebar.getByRole("link", { name: "Resume studio" }).click();
  await expect(portfolio).toHaveAttribute("aria-expanded", "true");
  await expect(sidebar.getByRole("link", { name: "Resume studio" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page).toHaveURL(/\/resume\/$/);

  await sidebar.getByRole("link", { name: "Applications", exact: true }).click();
  await expect(sidebar.getByRole("link", { name: "Application preparation" })).toBeVisible();
  await expect(sidebar.getByRole("link", { name: "Interview warm-up" })).toHaveCount(0);
  await sidebar.getByRole("link", { name: "Mock interview", exact: true }).click();
  const warmup = sidebar.getByRole("link", { name: "Interview warm-up" });
  await expect(warmup).toBeVisible();
  await expect(sidebar.getByRole("link", { name: "Application preparation" })).toHaveCount(0);
  await warmup.click();
  await expect(warmup).toHaveAttribute("aria-current", "page");
  await expect(
    sidebar.getByRole("link", { name: "Mock interview", exact: true }),
  ).not.toHaveAttribute("aria-current", "page");

  await page.keyboard.press("Control+k");
  const palette = page.getByRole("dialog", { name: "Quick navigation" });
  await palette.getByRole("searchbox").fill("Catalog studio");
  await expect(palette.getByRole("link", { name: "Catalog studio" })).toHaveAttribute(
    "href",
    "/admin/",
  );
});

test("mobile navigation exposes localized groups without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/learning/");
  await page.getByRole("button", { name: "中文 繁體中文", exact: true }).click();
  await page.getByRole("button", { name: "開啟導覽", exact: true }).click();
  const sidebar = page.getByRole("navigation", { name: "主要導覽" });
  await expect(sidebar.getByRole("button", { name: "技能與學習" })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  const live = process.env.ROLEFOUNDRY_CATALOG_ENABLED === "true";
  const link = sidebar.getByRole("link", { name: live ? "學習" : "學習路徑", exact: true });
  await expect(link).toHaveAttribute("aria-current", live ? "location" : "page");
  await expect(link).toBeFocused();
  await sidebar.getByRole("button", { name: "技能與學習" }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "開啟導覽", exact: true }).click();
  await expect(page.locator("#workspace-navigation .brand")).toBeFocused();
  await sidebar.getByRole("button", { name: "應徵追蹤的子頁面" }).click();
  await expect(page).toHaveURL(/\/learning\/$/);
  await expect(sidebar.locator('a[href="/prepare/"]')).toBeVisible();
  await sidebar.getByRole("button", { name: "履歷與作品集" }).click();
  await expect(sidebar.getByRole("link", { name: "履歷工作室" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await sidebar.getByRole("link", { name: "履歷工作室" }).click();
  await expect(page.getByRole("button", { name: "開啟導覽", exact: true })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await expect(page).toHaveURL(/\/resume\/$/);
});

test("mobile navigation stays open when the visitor keeps an unsaved exercise", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/warmup/");
  const draft = page.getByLabel("Outcome and supporting evidence", { exact: true });
  await draft.fill("Keep this unfinished practice.");
  const toggle = page.locator("button.mobile-menu");
  await toggle.click();
  const sidebar = page.getByRole("navigation", { name: "Main navigation" });
  const stay = page.waitForEvent("dialog").then((dialog) => dialog.dismiss());
  await Promise.all([stay, sidebar.getByRole("link", { name: "Discover roles" }).click()]);
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page).toHaveURL(/\/warmup\/$/);
  await expect(draft).toHaveValue("Keep this unfinished practice.");
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
});

test("mobile navigation keeps keyboard focus inside the menu and resumes focus on dismissal", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/jobs/");
  const open = page.getByRole("button", { name: "Open navigation", exact: true });
  await open.click();
  const drawer = page.getByRole("dialog", { name: "Main navigation", exact: true });
  const brand = drawer.locator(".brand");
  const last = drawer.getByRole("button", { name: "Site & tools", exact: true });
  await expect(drawer).toBeVisible();
  await expect(page.locator(".main-shell")).toHaveAttribute("inert", "");

  await last.focus();
  await page.locator("button.mobile-menu").evaluate((button: HTMLButtonElement) => button.focus());
  await expect(last).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(brand).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(last).toBeFocused();

  const quick = drawer.getByRole("button", { name: "Quick navigation", exact: true });
  await quick.focus();
  await page.keyboard.press("Enter");
  const palette = page.getByRole("dialog", { name: "Quick navigation", exact: true });
  await expect(palette.getByRole("searchbox")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(palette).toBeHidden();
  await expect(drawer).toBeVisible();
  await expect(quick).toBeFocused();

  await drawer.getByRole("button", { name: "Close navigation", exact: true }).click();
  await expect(drawer).toBeHidden();
  await expect(open).toBeFocused();
  await expect(page.getByRole("main")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("quick navigation accepts multilingual task names and navigates results by keyboard", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/jobs/");
  await expect(page.locator(".command-trigger")).toHaveAttribute("aria-keyshortcuts", /Control/);
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Quick navigation" });
  const search = dialog.getByRole("searchbox");
  await expect(search).toBeFocused();
  for (const term of ["CV", "履歴書", "履歷", "résumé"]) {
    await search.fill(term);
    await expect(dialog.getByRole("link")).toHaveCount(1);
    await expect(dialog.getByRole("link")).toHaveAttribute("href", "/resume/");
  }
  await search.fill("letter cover");
  await expect(dialog.getByRole("link")).toHaveAttribute("href", "/prepare/");
  await search.fill("no-page-matches-this");
  await expect(dialog.getByRole("status")).toContainText("No matching pages");
  await search.press("Enter");
  await expect(dialog).toBeVisible();
  await search.fill("interview");
  const links = dialog.getByRole("link");
  await search.press("ArrowDown");
  await expect(links.first()).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(links.nth(1)).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(search).toBeFocused();
  await search.press("ArrowUp");
  await expect(links.last()).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(search).toBeFocused();
  await search.fill("履歷");
  await search.evaluate((el) =>
    el.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        isComposing: true,
        bubbles: true,
        cancelable: true,
      }),
    ),
  );
  await expect(page).toHaveURL(/\/jobs\/$/);
  await expect(dialog).toBeVisible();
  await search.press("Escape");
  await expect(dialog).not.toBeVisible();
});

test("finds focused exercises only on demand when the public catalog is available", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/jobs/");
  await expect(page.locator(".command-trigger")).toHaveAttribute("aria-keyshortcuts", /Control/);
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Quick navigation" });
  const search = dialog.getByRole("searchbox");
  await expect(dialog.locator('a[href*="/courses/practice/"]')).toHaveCount(0);
  await search.fill("ＳＱＬ");
  if (process.env.ROLEFOUNDRY_CATALOG_ENABLED !== "true") {
    await expect(dialog.getByRole("status")).toContainText("No matching pages");
    await expect(dialog.getByRole("link")).toHaveCount(0);
    return;
  }
  const exercise = dialog.getByRole("link");
  await expect(exercise).toHaveAttribute("href", "/courses/practice/sql-analytics/");
  await search.fill("提示詞");
  await expect(exercise).toHaveAttribute("href", "/courses/prompt-benchmark/");
  await search.fill("画像分類");
  await expect(exercise).toHaveAttribute("href", "/courses/practice/pytorch-classifier/");
  await search.fill("csv python");
  await expect(exercise).toHaveAttribute("href", "/courses/practice/python-csv/");
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await search.press("Enter");
  await expect(page).toHaveURL(/\/courses\/practice\/python-csv\/$/);
  await expect(dialog).not.toBeVisible();
});
