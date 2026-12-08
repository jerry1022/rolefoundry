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
