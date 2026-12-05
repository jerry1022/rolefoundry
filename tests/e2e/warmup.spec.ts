import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";

test("guest warm-up preserves separate drafts, exports self-review and keeps answers local", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const writes: string[] = [],
    privateReads: string[] = [];
  page.on("request", (request) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method())) writes.push(request.url());
    if (/\/api\/v1\/(interviews|applications|outcomes|profile|gateway)/.test(request.url()))
      privateReads.push(request.url());
  });
  await page.goto("/warmup/");
  await expect(page.getByRole("heading", { name: "Interview warm-up", exact: true })).toBeVisible();
  const download = page.getByRole("button", { name: "Download this practice", exact: true });
  await expect(download).toBeDisabled();
  await page
    .getByLabel("Your own actions and reasoning", { exact: true })
    .fill("Private rehearsal: I compared two retrieval approaches.");
  await page
    .getByLabel("One improvement for the next attempt", { exact: true })
    .fill("Explain the held-out evaluation and its limits.");
  await page.getByLabel("I explained my own contribution clearly.", { exact: true }).check();
  await page.getByLabel("Choose a practice question", { exact: true }).selectOption("1");
  await expect(page.getByLabel("Your own actions and reasoning", { exact: true })).toBeEmpty();
  await page.getByLabel("Context and constraints", { exact: true }).fill("Second question draft.");
  await page.getByLabel("Choose a practice question", { exact: true }).selectOption("0");
  await expect(page.getByLabel("Your own actions and reasoning", { exact: true })).toContainText(
    "Private rehearsal:",
  );
  const downloaded = page.waitForEvent("download");
  await download.click();
  const file = await downloaded;
  expect(file.suggestedFilename()).toBe("interview-warmup.txt");
  const text = await readFile((await file.path())!, "utf8");
  expect(text).toContain("Private rehearsal:");
  expect(text).toContain("Explain the held-out evaluation and its limits.");
  expect(text).toContain("[x] I explained my own contribution clearly.");
  expect(text).toContain("[ ] I can support the outcome");
  expect(text).toContain("This is not an AI assessment");
  expect(text).not.toContain("Second question draft.");
  for (const language of ["EN English", "中文 繁體中文", "日本語 日本語"]) {
    await page.getByRole("button", { name: language, exact: true }).click();
    await expect(page.locator("#warmup-action")).toHaveValue(
      "Private rehearsal: I compared two retrieval approaches.",
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  }
  await page.getByRole("button", { name: "EN English", exact: true }).click();
  await page.getByRole("button", { name: "Dark theme", exact: true }).click();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath("warmup-mobile-dark.png"), fullPage: true });
  await page.getByRole("button", { name: "Light theme", exact: true }).click();
  await page.screenshot({ path: testInfo.outputPath("warmup-mobile-light.png"), fullPage: true });
  await page.getByRole("button", { name: "Clear this answer", exact: true }).click();
  await page.getByRole("button", { name: "Keep this answer", exact: true }).click();
  await expect(page.locator("#warmup-action")).not.toBeEmpty();
  await page.getByRole("button", { name: "Clear this answer", exact: true }).click();
  await page.getByRole("button", { name: "Confirm clear", exact: true }).click();
  await expect(page.locator("#warmup-action")).toBeEmpty();
  await expect(
    page.getByLabel("I explained my own contribution clearly.", { exact: true }),
  ).not.toBeChecked();
  await page.getByLabel("Choose a practice question", { exact: true }).selectOption("1");
  await expect(page.locator("#warmup-context")).toHaveValue("Second question draft.");
  expect(
    await page.evaluate(() =>
      JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }),
    ),
  ).not.toContain("Second question draft.");
  expect(page.url()).not.toContain("draft");
  page.once("dialog", (dialog) => dialog.accept());
  await page.reload();
  await expect(page.locator("#warmup-context")).toBeEmpty();
  await page.getByLabel("Choose a practice question", { exact: true }).selectOption("1");
  await expect(page.locator("#warmup-context")).toBeEmpty();
  expect(writes).toEqual([]);
  expect(privateReads).toEqual([]);
});
