import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
import {
  serializeWarmupDraft,
  type PortableWarmup,
} from "../../src/modules/outcomes/portable-warmup";
import { parsePracticeReview } from "../../src/modules/outcomes/portable-review";
test.use({ reducedMotion: "reduce" });
const sample = (): PortableWarmup => ({
  format: "rolefoundry-interview-warmup",
  version: 1,
  locale: "zh-TW",
  question: "Authored question: what did you contribute?",
  role: { title: "Authored role", company: "Local fixture" },
  fields: {
    context: "Private reader fixture 🧪",
    action: "<script>window.__unsafe = true</script>",
    evidence: "An observable result",
    next: "Clarify the comparison",
  },
  checked: [0, 2],
});
const upload = async (page: Page, raw = serializeWarmupDraft(sample())) => {
  const input = page.getByLabel("Practice answer file (JSON)", { exact: true });
  await expect(input).toBeEnabled();
  await input.setInputFiles({
    name: "practice.json",
    mimeType: "application/json",
    buffer: Buffer.from(raw),
  });
};
test("guest reads, comments and downloads a complete review without requests or answer storage", async ({
  page,
}, info) => {
  const requests: string[] = [];
  page.on("request", (r) => {
    if (
      new URL(r.url()).pathname.startsWith("/api/") ||
      !["GET", "HEAD", "OPTIONS"].includes(r.method())
    )
      requests.push(r.url());
  });
  await page.goto("/review/");
  await expect(
    page.getByRole("heading", { name: "Review a practice answer", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Download review (JSON)", exact: true }),
  ).toHaveCount(0);
  await upload(page);
  await expect(page.getByText(sample().fields.action, { exact: true })).toBeVisible();
  expect(await page.evaluate(() => Reflect.get(window, "__unsafe"))).toBeUndefined();
  await expect(
    page.getByRole("button", { name: "Download review (JSON)", exact: true }),
  ).toBeDisabled();
  await page
    .getByLabel("What was clear, and what needs explaining?", { exact: true })
    .fill("Explain the alternative you rejected.");
  const waiting = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download review (JSON)", exact: true }).click();
  const downloaded = await waiting,
    raw = await readFile((await downloaded.path())!);
  expect(downloaded.suggestedFilename()).toBe("rolefoundry-practice-review.json");
  const result = parsePracticeReview(raw);
  expect(result.warmup).toEqual(sample());
  expect(result.comments.clarity).toBe("Explain the alternative you rejected.");
  await expect(page.getByRole("status").filter({ hasText: "Review downloaded." })).toBeVisible();
  const textWaiting = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download review (text)", exact: true }).click();
  const text = await readFile((await (await textWaiting).path())!, "utf8");
  expect(text).toContain(sample().fields.context);
  expect(text).toContain(result.comments.clarity);
  expect(text).toContain("not verified employer feedback");
  expect(requests).toEqual([]);
  expect(
    await page.evaluate(() =>
      JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }),
    ),
  ).not.toMatch(/Private reader fixture|alternative you rejected/);
  await page.locator(".practice-review").screenshot({ path: info.outputPath("reader-review.png") });
});
test("invalid replacement preserves existing source and comments, with bounded errors", async ({
  page,
}) => {
  await page.goto("/review/");
  await upload(page);
  const field = page.getByLabel("What should the next attempt improve?", { exact: true });
  await field.fill("Keep this private comment.");
  page.on("dialog", (d) => d.accept());
  for (const raw of [
    "{private-sentinel",
    JSON.stringify({ ...sample(), ownerId: "forged" }),
    "x".repeat(65537),
  ]) {
    await upload(page, raw);
    await expect(page.locator(".practice-review [role=alert]")).toHaveText(
      "Choose a valid RoleFoundry warm-up JSON file of 64 KiB or less.",
    );
    await expect(field).toHaveValue("Keep this private comment.");
    await expect(page.getByText(sample().question, { exact: true })).toBeVisible();
  }
});
test("cancelled replacement and navigation keep work; clear requires confirmation", async ({
  page,
}) => {
  await page.goto("/review/");
  await upload(page);
  const field = page.getByLabel("What should the next attempt improve?", { exact: true });
  await field.fill("Retained comment.");
  page.on("dialog", (d) => d.dismiss());
  const replacement = sample();
  replacement.question = "A different authored question?";
  await upload(page, serializeWarmupDraft(replacement));
  await expect(page.getByText(sample().question, { exact: true })).toBeVisible();
  await page.locator('.practice-review a[href="/warmup/"]').click();
  await expect(page).toHaveURL(/\/review\/$/);
  await expect(field).toHaveValue("Retained comment.");
  await page.getByRole("button", { name: "Clear this review", exact: true }).click();
  await expect(field).toHaveValue("Retained comment.");
  page.removeAllListeners("dialog");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Clear this review", exact: true }).click();
  await expect(field).toHaveCount(0);
});
test("delayed reads cannot restore a cleared review", async ({ page }) => {
  await page.addInitScript(() => {
    const original = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = function () {
      return new Promise<ArrayBuffer>((resolve) => {
        Reflect.set(window, "__releaseReview", async () => resolve(await original.call(this)));
      });
    };
  });
  await page.goto("/review/");
  await upload(page);
  await expect(
    page.getByRole("status").filter({ hasText: "Reading your warm-up draft…" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear this review", exact: true }).click();
  await page.evaluate(() => Reflect.get(window, "__releaseReview")());
  await expect(page.getByText(sample().question, { exact: true })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Download review (JSON)", exact: true }),
  ).toHaveCount(0);
});
test("three languages and both mobile themes retain content and accessible controls", async ({
  page,
}, info) => {
  await page.goto("/review/");
  await upload(page);
  await page
    .getByLabel("What should the next attempt improve?", { exact: true })
    .fill("Retain multilingual review.");
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [language, locale, title, label, dark, light] of [
    [
      "EN English",
      "en",
      "Review a practice answer",
      "Download review (JSON)",
      "Dark theme",
      "Light theme",
    ],
    ["中文 繁體中文", "zh-TW", "回饋練習回答", "下載回饋（JSON）", "深色主題", "淺色主題"],
    [
      "日本語 日本語",
      "ja",
      "練習回答にフィードバック",
      "レビューをダウンロード（JSON）",
      "ダークテーマ",
      "ライトテーマ",
    ],
  ]) {
    await page.getByRole("button", { name: language, exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
    await expect(page.locator(".breadcrumb strong")).toHaveText(title);
    await expect(page.getByRole("button", { name: label, exact: true })).toBeEnabled();
    await expect(page.locator(".practice-review textarea").last()).toHaveValue(
      "Retain multilingual review.",
    );
    const warnings: Record<string, string> = {
      en: "Leave this review? The file and comments in this page will be cleared. Download your review first if you want to keep it.",
      "zh-TW": "要離開這次回饋嗎？此頁面的檔案與意見將會清除，想保留請先下載回饋。",
      ja: "このレビューを終了しますか？このページのファイルとコメントは消去されます。残したい場合は先にダウンロードしてください。",
    };
    const prompt = page.waitForEvent("dialog");
    page.once("dialog", (d) => d.dismiss());
    await page.locator('.practice-review a[href="/warmup/"]').click();
    expect((await prompt).message()).toBe(warnings[locale]);
    await expect(page).toHaveURL(/\/review\/$/);
    for (const theme of [dark, light]) {
      await page.getByRole("button", { name: theme, exact: true }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    }
  }
  await page
    .locator(".practice-review")
    .screenshot({ path: info.outputPath("reader-review-ja-mobile.png") });
});
test("reload warns before discarding and never restores the review from storage", async ({
  page,
}) => {
  await page.goto("/review/");
  await upload(page);
  const comment = page.getByLabel("What should the next attempt improve?", { exact: true });
  await comment.fill("Private transient comment.");
  let warnings = 0;
  page.once("dialog", async (dialog) => {
    expect(dialog.type()).toBe("beforeunload");
    warnings++;
    await dialog.accept();
  });
  await page.reload();
  expect(warnings).toBe(1);
  await expect(page.locator(".practice-review-source")).toHaveCount(0);
  await expect(comment).toHaveCount(0);
  await page.getByText("Paste a reusable draft (JSON)", { exact: true }).click();
  await expect(page.getByLabel("Practice draft JSON", { exact: true })).toHaveValue("");
});
test("warm-up links to the reader tool in a new tab without transferring answers", async ({
  page,
}) => {
  await page.goto("/warmup/");
  await page.locator("#warmup-action").fill("Keep this answer in its original tab.");
  const link = page.getByRole("link", { name: "Open reader feedback tool ↗", exact: true });
  await expect(link).toHaveAttribute("href", "/review/");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  const waiting = page.waitForEvent("popup");
  await link.click();
  const popup = await waiting;
  await expect(popup).toHaveURL(/\/review\/$/);
  await expect(popup.locator(".practice-review-source")).toHaveCount(0);
  await expect(page.locator("#warmup-action")).toHaveValue("Keep this answer in its original tab.");
  await popup.close();
});
