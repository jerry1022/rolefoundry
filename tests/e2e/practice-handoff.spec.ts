import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { fakeVoice, voiceMetric } from "../support/voice-rehearsal";
import { parseWarmupDraft } from "../../src/modules/outcomes/portable-warmup";
import { parsePracticeReview } from "../../src/modules/outcomes/portable-review";

test.use({ reducedMotion: "reduce" });
test("handing off a selected written answer keeps a different question's audio private in its original tab", async ({
  page,
}) => {
  await fakeVoice(page);
  const requests: string[] = [];
  page.context().on("request", (request) => {
    if (
      !["GET", "HEAD", "OPTIONS"].includes(request.method()) ||
      new URL(request.url()).pathname.startsWith("/api/")
    )
      requests.push(request.url());
  });
  await page.goto("/warmup/");
  await page.locator("#warmup-action").fill("Authored first-question answer.");
  await page.getByRole("button", { name: "Record my answer", exact: true }).click();
  await page.getByRole("button", { name: "Stop recording", exact: true }).click();
  const audio = page.locator(".warmup-voice audio");
  await expect(audio).toBeVisible();
  const originalUrl = await audio.getAttribute("src");
  await page.locator("#warmup-question").selectOption("1");
  await page.locator("#warmup-action").fill("Authored trade-off answer for a reader.");
  const question =
    "Explain a technical trade-off you made. Which alternatives did you consider, what constraints mattered, and how did you check the decision?";
  await expect(page.locator(".warmup-voice-clip")).toContainText(
    "Describe a project where your own contribution changed the outcome.",
  );
  const exporting = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download reusable draft (JSON)", exact: true }).click();
  const raw = await readFile((await (await exporting).path())!),
    source = parseWarmupDraft(raw);
  expect(source.question).toBe(question);
  expect(source.fields.action).toBe("Authored trade-off answer for a reader.");
  expect(raw.toString()).not.toContain(originalUrl);
  const opening = page.waitForEvent("popup");
  await page.getByRole("link", { name: "Open reader feedback tool ↗", exact: true }).click();
  const reader = await opening;
  await expect(reader).toHaveURL(/\/review\/$/);
  expect(new URL(reader.url()).search).toBe("");
  await expect(reader.locator(".practice-review-source")).toHaveCount(0);
  await reader
    .getByLabel("Practice answer file (JSON)", { exact: true })
    .setInputFiles({ name: "practice.json", mimeType: "application/json", buffer: raw });
  await expect(reader.getByText(question, { exact: true })).toBeVisible();
  await expect(reader.locator("audio")).toHaveCount(0);
  await reader
    .getByLabel("What should the next attempt improve?", { exact: true })
    .fill("Explain the rejected alternative and the constraint.");
  const returning = reader.waitForEvent("download");
  await reader.getByRole("button", { name: "Download review (JSON)", exact: true }).click();
  const review = parsePracticeReview(await readFile((await (await returning).path())!));
  expect(review.warmup).toEqual(source);
  expect(review.comments.next).toBe("Explain the rejected alternative and the constraint.");
  await reader.close();
  await expect(audio).toHaveAttribute("src", originalUrl!);
  await expect(page.locator("#warmup-action")).toHaveValue(
    "Authored trade-off answer for a reader.",
  );
  await page.locator("#warmup-question").selectOption("0");
  await expect(page.locator("#warmup-action")).toHaveValue("Authored first-question answer.");
  expect(await voiceMetric(page, "requests")).toBe(1);
  expect(await voiceMetric(page, "stopped")).toBe(1);
  expect(await voiceMetric(page, "revoked")).not.toContain(originalUrl);
  expect(requests).toEqual([]);
});
