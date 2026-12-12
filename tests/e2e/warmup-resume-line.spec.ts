import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";

test.use({ reducedMotion: "reduce", viewport: { width: 320, height: 844 } });

async function download(page: Page, name: string) {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name, exact: true }).click(),
  ]);
  return readFile(await file.path(), "utf8");
}
test("keeps resumes separate from warm-up exports across edits, languages and questions", async ({
  page,
}) => {
  const writes: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("private-marker") || request.method() !== "GET")
      writes.push(request.url());
  });
  await page.goto("/warmup/");
  await expect(page.locator(".command-trigger")).toHaveAttribute("aria-keyshortcuts", /Control/);
  const box = page.locator(".warmup-resume-line");
  const action = page.locator("#warmup-action"),
    evidence = page.locator("#warmup-evidence");
  const editor = box.getByRole("textbox");
  await box.locator("summary").click();
  await box.getByRole("button", { name: "Describe your own action first" }).click();
  await expect(action).toBeFocused();
  await page.locator("#warmup-context").fill("Private employer name");
  await action.fill("Built a Python\nexport");
  await box.getByRole("button", { name: "Add an outcome or evidence first" }).click();
  await expect(evidence).toBeFocused();
  await evidence.fill("Validated six files");
  await page.locator("#warmup-next").fill("Future goal");
  await box.getByRole("button", { name: "Combine action and result" }).click();
  await expect(editor).toHaveValue("Built a Python export — Validated six files");
  await expect(editor).toBeFocused();
  const edited = "Edited resume line private-marker";
  await editor.fill(edited);
  expect(await download(page, "Download resume line (TXT)")).toBe(edited + "\n");
  expect(await download(page, "Download this practice")).not.toContain(edited);
  expect(await download(page, "Download reusable draft (JSON)")).not.toContain(edited);
  await evidence.fill("Updated evidence");
  const rebuild = box.getByRole("button", { name: "Rebuild from this answer" });
  page.once("dialog", (d) => d.dismiss());
  await rebuild.click();
  await expect(editor).toHaveValue(edited);
  await page.locator("#warmup-question").selectOption("1");
  await box.locator("summary").click();
  await expect(editor).toHaveCount(0);
  await page.locator("#warmup-question").selectOption("0");
  await box.locator("summary").click();
  await expect(editor).toHaveValue(edited);
  for (const [name, lang] of [
    ["中文 繁體中文", "zh-TW"],
    ["日本語 日本語", "ja"],
    ["EN English", "en"],
  ]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await expect(editor).toHaveValue(edited);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  expect(
    (await new AxeBuilder({ page }).include(".warmup-resume-line").analyze()).violations,
  ).toEqual([]);
  page.once("dialog", (d) => d.accept());
  await rebuild.click();
  await expect(editor).toHaveValue("Built a Python export — Updated evidence");
  await page.getByRole("button", { name: "Clear this answer", exact: true }).click();
  await page.getByRole("button", { name: "Confirm clear", exact: true }).click();
  await expect(editor).toHaveCount(0);
  await expect(action).toHaveValue("");
  expect(writes).toEqual([]);
});

test("keeps the simulation label on a resume line even after editing the text", async ({
  page,
}) => {
  await page.goto("/warmup/?traceReview=route%2Cargument%2Cclaim%2Cpass");
  await page.getByText("Preview simulated agent trace results", { exact: true }).click();
  await page.getByRole("button", { name: "Add simulated results to this answer" }).click();
  await page.locator("#warmup-action").fill("Reviewed four traces");
  const box = page.locator(".warmup-resume-line");
  await box.locator("summary").click();
  await box.getByRole("button", { name: "Combine action and result" }).click();
  await box.getByRole("textbox").fill("Reviewed the trace outputs");
  expect(await download(page, "Download resume line (TXT)")).toBe(
    "Simulated exercise · Reviewed the trace outputs\n",
  );
});
