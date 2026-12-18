import { expect, test } from "@playwright/test";

test("shows a public sample report with a practical next step in all three languages", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/interviews/");
  const requests: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (
      url.pathname.startsWith("/api/v1/interviews") ||
      !["GET", "HEAD"].includes(request.method())
    )
      requests.push(request.url());
  });
  await page.getByRole("link", { name: "View sample feedback" }).click();
  await expect(page).toHaveURL(/\/interviews\/sample\/$/);
  await expect(page.getByRole("heading", { name: "Sample interview feedback" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Fictional answer" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Observed strength" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "What to strengthen" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: /^Building and Evaluating Advanced RAG/ }),
  ).toHaveAttribute("href", "https://www.deeplearning.ai/courses/building-evaluating-advanced-rag");
  await expect(
    page.getByRole("link", { name: "Open the RAG benchmark worksheet" }),
  ).toHaveAttribute("href", "/courses/rag-project/");
  await expect(page.getByRole("link", { name: "Start a guest warm-up" })).toHaveAttribute(
    "href",
    "/warmup/",
  );
  await page.getByRole("button", { name: "中文 繁體中文", exact: true }).click();
  await expect(page.getByRole("heading", { name: "面試回饋範例" })).toBeVisible();
  await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
  await expect(page.getByRole("heading", { name: "面接フィードバックの例" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(requests).toEqual([]);
  await page.getByRole("button", { name: "EN English", exact: true }).click();
  await page.getByRole("link", { name: "Open the RAG benchmark worksheet" }).click();
  await expect(page).toHaveURL(/\/courses\/rag-project\/$/);
  await expect(page.getByRole("heading", { name: "Build a RAG portfolio project" })).toBeVisible();
});

for (const [slug, locale, stored, title] of [
  ["zh-tw", "zh-TW", "ja", "面試回饋範例"],
  ["ja", "ja", "zh-TW", "面接フィードバックの例"],
] as const) {
  test(
    "serves " + locale + " sample feedback before hydration without changing the saved language",
    async ({ page }) => {
      const url = "/interviews/sample/" + slug + "/";
      await page.addInitScript(
        (pref) => localStorage.setItem("rolefoundry.locale.v1", pref),
        stored,
      );
      await page.setViewportSize({ width: 320, height: 840 });
      const res = await page.goto(url);
      expect(res?.status()).toBe(200);
      expect(await res!.text()).toContain("<h1>" + title + "</h1>");
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        "href",
        "https://rolefoundry.vercel.app" + url,
      );
      await expect(page.locator('link[hreflang="x-default"]')).toHaveAttribute(
        "href",
        "https://rolefoundry.vercel.app/interviews/sample/",
      );
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.locator("main h1")).toHaveText(title);
      expect(await page.evaluate(() => localStorage.getItem("rolefoundry.locale.v1"))).toBe(stored);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await page.getByRole("button", { name: "EN English", exact: true }).click();
      await expect(page.locator("main h1")).toHaveText("Sample interview feedback");
      expect(await page.evaluate(() => localStorage.getItem("rolefoundry.locale.v1"))).toBe("en");
    },
  );
}
