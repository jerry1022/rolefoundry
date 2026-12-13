import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import {
  fakeVoice,
  nativeSyntheticVoice,
  voiceMetric,
  voiceMode,
  voiceAction,
} from "../support/voice-rehearsal";
test.use({ reducedMotion: "reduce" });
async function recordAndStop(page: import("@playwright/test").Page) {
  await page.getByRole("button", { name: "Record my answer", exact: true }).click();
  await expect(page.getByRole("button", { name: "Stop recording", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Stop recording", exact: true }).click();
  await expect(page.locator(".warmup-voice audio")).toBeVisible();
}
test("native audio encodes and plays where supported, otherwise retains written practice", async ({
  page,
}, testInfo) => {
  await nativeSyntheticVoice(page);
  const writes: string[] = [];
  page.on("request", (r) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(r.method())) writes.push(r.url());
  });
  await page.goto("/warmup/");
  // Linux WebKit can lack MediaRecorder even though macOS WebKit provides it.
  // Exercise the real capability contract rather than skipping that engine.
  if (!(await page.evaluate(() => typeof MediaRecorder !== "undefined"))) {
    await expect(
      page.getByRole("button", { name: "Record my answer", exact: true }),
    ).toBeDisabled();
    await expect(
      page.getByText(
        "This browser cannot record audio here. You can continue with written practice.",
        { exact: true },
      ),
    ).toBeVisible();
    await page.locator("#warmup-action").fill("Native unsupported written alternative.");
    await expect(page.locator("#warmup-action")).toHaveValue(
      "Native unsupported written alternative.",
    );
    expect(await voiceMetric(page, "requests")).toBe(0);
    expect(writes).toEqual([]);
    return;
  }
  await expect(page.getByRole("button", { name: "Record my answer", exact: true })).toBeEnabled();
  expect(await voiceMetric(page, "requests")).toBe(0);
  await page.locator("#warmup-action").fill("Private authored voice rehearsal text.");
  await page.getByRole("button", { name: "Record my answer", exact: true }).click();
  await expect(page.getByRole("button", { name: "Stop recording", exact: true })).toBeVisible();
  await expect
    .poll(async () => (await page.getByRole("timer").textContent())?.slice(0, 5))
    .not.toBe("00:00");
  // Wall-clock UI duration does not prove the OS audio graph has delivered data.
  // Chromium may initially emit a one-byte placeholder; wait for media bytes.
  await expect.poll(() => voiceMetric(page, "encodedBytes")).toBeGreaterThan(1);
  expect(await voiceMetric(page, "audioTime")).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Stop recording", exact: true }).click();
  const audio = page.locator(".warmup-voice audio");
  await expect(audio).toBeVisible();
  expect(await voiceMetric(page, "requests")).toBe(1);
  expect(await voiceMetric(page, "stopped")).toBe(1);
  await audio.evaluate(async (element: HTMLAudioElement) => {
    element.muted = true;
    await element.play();
  });
  await expect
    .poll(() => audio.evaluate((element: HTMLAudioElement) => element.currentTime))
    .toBeGreaterThan(0);
  await audio.evaluate((element: HTMLAudioElement) => element.pause());
  const downloading = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download recording", exact: true }).click();
  const downloaded = await downloading,
    bytes = await readFile((await downloaded.path())!);
  expect(downloaded.suggestedFilename()).toMatch(/^rolefoundry-voice-practice\.(webm|ogg|m4a)$/);
  expect(bytes.length).toBeGreaterThan(100);
  if (downloaded.suggestedFilename().endsWith(".webm"))
    expect(bytes.subarray(0, 4).toString("hex")).toBe("1a45dfa3");
  else if (downloaded.suggestedFilename().endsWith(".ogg"))
    expect(bytes.subarray(0, 4).toString()).toBe("OggS");
  else expect(bytes.subarray(4, 8).toString()).toBe("ftyp");
  expect(
    await page.evaluate(() =>
      JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }),
    ),
  ).not.toContain("Private authored voice");
  expect(writes).toEqual([]);
  await page
    .locator(".warmup-voice")
    .screenshot({ path: testInfo.outputPath("native-local-voice.png") });
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Clear recording", exact: true }).click();
  await expect(audio).toHaveCount(0);
  await expect(page.locator("#warmup-action")).toHaveValue(
    "Private authored voice rehearsal text.",
  );
});

test("unsupported recording retains written practice", async ({ page }) => {
  await fakeVoice(page, { unsupported: true });
  await page.goto("/warmup/");
  await expect(page.getByRole("button", { name: "Record my answer", exact: true })).toBeDisabled();
  await expect(
    page.getByText(
      "This browser cannot record audio here. You can continue with written practice.",
      { exact: true },
    ),
  ).toBeVisible();
  await page.locator("#warmup-action").fill("Supported written alternative.");
  expect(await voiceMetric(page, "requests")).toBe(0);
});
test("an empty native-style result keeps the written answer and explains retrying", async ({
  page,
}) => {
  await fakeVoice(page);
  await page.goto("/warmup/");
  await voiceMode(page, "empty");
  await page.locator("#warmup-action").fill("Keep this answer after an empty recording.");
  await page.getByRole("button", { name: "Record my answer", exact: true }).click();
  await page.getByRole("button", { name: "Stop recording", exact: true }).click();
  await expect(
    page.getByText("No audio was recorded. Your written answers are kept.", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".warmup-voice audio")).toHaveCount(0);
  await expect(page.locator("#warmup-action")).toHaveValue(
    "Keep this answer after an empty recording.",
  );
  expect(await voiceMetric(page, "stopped")).toBe(1);
});
test("denied permission retains written practice", async ({ page }) => {
  await fakeVoice(page);
  await page.goto("/warmup/");
  await voiceMode(page, "denied");
  await page.locator("#warmup-action").fill("Permission denial must not erase this answer.");
  await page.getByRole("button", { name: "Record my answer", exact: true }).click();
  await expect(
    page.getByText(
      "Microphone access or recording is unavailable. Your written answers and previous recording are kept.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(page.locator("#warmup-action")).toHaveValue(
    "Permission denial must not erase this answer.",
  );
  expect(await voiceMetric(page, "requests")).toBe(1);
  expect(await voiceMetric(page, "started")).toBe(0);
});

test("cancelled requests and late grants after navigation release their sources", async ({
  page,
}) => {
  await fakeVoice(page);
  await page.goto("/warmup/");
  await voiceMode(page, "pending");
  await page.getByRole("button", { name: "Record my answer", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Cancel microphone request", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cancel microphone request", exact: true }).click();
  await voiceAction(page, "resolve");
  await expect.poll(() => voiceMetric(page, "stopped")).toBe(1);
  expect(await voiceMetric(page, "started")).toBe(0);
  await expect(page.locator(".warmup-voice audio")).toHaveCount(0);
  await page.getByRole("button", { name: "Record my answer", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Cancel microphone request", exact: true }),
  ).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("link", { name: "Build my preparation plan", exact: true }).click();
  await expect(page).toHaveURL(/\/prepare\/$/);
  await voiceAction(page, "resolve");
  await expect.poll(() => voiceMetric(page, "stopped")).toBe(2);
  expect(await voiceMetric(page, "started")).toBe(0);
});

test("changing question and hiding the tab stop capture without relabelling previous audio", async ({
  page,
}) => {
  await fakeVoice(page);
  await page.goto("/warmup/");
  await page.locator("#warmup-action").fill("The first written answer is still here.");
  await page.getByRole("button", { name: "Record my answer", exact: true }).click();
  await expect(page.getByRole("button", { name: "Stop recording", exact: true })).toBeVisible();
  await page.locator("#warmup-question").selectOption("1");
  await expect(
    page.getByText("Recording stopped because you changed the question.", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".warmup-voice-clip")).toContainText(
    "Describe a project where your own contribution changed the outcome.",
  );
  expect(await voiceMetric(page, "stopped")).toBe(1);
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Record the selected question", exact: true }).click();
  await expect(page.getByRole("button", { name: "Stop recording", exact: true })).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(
    page.getByText("Recording stopped when you left this tab.", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".warmup-voice-clip")).toContainText(
    "Explain a technical trade-off you made.",
  );
  expect(await voiceMetric(page, "stopped")).toBe(2);
  await page.locator("#warmup-question").selectOption("0");
  await expect(page.locator("#warmup-action")).toHaveValue(
    "The first written answer is still here.",
  );
});

test("failed replacements keep old audio and interrupted recording remains recoverable", async ({
  page,
}) => {
  await fakeVoice(page);
  await page.goto("/warmup/");
  await recordAndStop(page);
  const audio = page.locator(".warmup-voice audio"),
    original = await audio.getAttribute("src");
  page.on("dialog", (d) => d.accept());
  await voiceMode(page, "denied");
  await page.getByRole("button", { name: "Record another attempt", exact: true }).click();
  await expect(
    page.getByText(
      "Microphone access or recording is unavailable. Your written answers and previous recording are kept.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(audio).toHaveAttribute("src", original!);
  await voiceMode(page, "constructor-error");
  await page.getByRole("button", { name: "Record another attempt", exact: true }).click();
  await expect.poll(() => voiceMetric(page, "stopped")).toBe(2);
  await expect(audio).toHaveAttribute("src", original!);
  expect(await voiceMetric(page, "revoked")).not.toContain(original);
  await voiceMode(page, "placeholder");
  await page.getByRole("button", { name: "Record another attempt", exact: true }).click();
  await expect(page.getByRole("button", { name: "Stop recording", exact: true })).toBeVisible();
  await expect(audio).toHaveCount(0);
  await page.getByRole("button", { name: "Stop recording", exact: true }).click();
  await expect(
    page.getByText("No audio was recorded. Your written answers are kept.", { exact: true }),
  ).toBeVisible();
  await expect(audio).toHaveAttribute("src", original!);
  expect(await voiceMetric(page, "stopped")).toBe(3);
  expect(await voiceMetric(page, "revoked")).not.toContain(original);
  await voiceMode(page, "ok");
  await page.getByRole("button", { name: "Record another attempt", exact: true }).click();
  await expect(page.getByRole("button", { name: "Stop recording", exact: true })).toBeVisible();
  await voiceAction(page, "fail");
  await expect(
    page.getByText("Recording was interrupted. Keep any available audio and try again.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(audio).toBeVisible();
  expect(await voiceMetric(page, "stopped")).toBe(4);
  expect(await voiceMetric(page, "revoked")).toContain(original);
  await page.getByRole("button", { name: "Clear recording", exact: true }).click();
  await expect(audio).toHaveCount(0);
});

test("navigation checks all written answers and recordings without persisting them", async ({
  page,
}) => {
  await fakeVoice(page);
  await page.goto("/warmup/");
  const blocked = () =>
    page.evaluate(() => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    });
  expect(await blocked()).toBe(false);
  await page.locator("#warmup-action").fill("An authored private answer stays only in memory.");
  await page.locator("#warmup-question").selectOption("1");
  expect(await blocked()).toBe(true);
  let accept = false;
  const prompts: string[] = [];
  page.on("dialog", async (d) => {
    prompts.push(d.message());
    if (accept) await d.accept();
    else await d.dismiss();
  });
  const next = page.getByRole("link", { name: "Build my preparation plan", exact: true });
  await next.click();
  await expect(page).toHaveURL(/\/warmup\/$/);
  expect(prompts).toEqual([
    "Leave this warm-up? Answers and recordings in this page will be cleared. Download anything you want to keep first.",
  ]);
  await page.locator("#warmup-question").selectOption("0");
  await page.getByRole("button", { name: "Clear this answer", exact: true }).click();
  await page.getByRole("button", { name: "Confirm clear", exact: true }).click();
  expect(await blocked()).toBe(false);
  await recordAndStop(page);
  expect(await blocked()).toBe(true);
  const url = await page.locator(".warmup-voice audio").getAttribute("src");
  await next.click();
  await expect(page.locator(".warmup-voice audio")).toBeVisible();
  expect(
    await page.evaluate(() =>
      JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }),
    ),
  ).not.toContain("blob:");
  await page.keyboard.press("Control+k");
  const menu = page.getByRole("dialog", { name: "Quick navigation", exact: true });
  await menu.getByRole("searchbox").fill("Application preparation");
  const warning = page.waitForEvent("dialog");
  await menu.getByRole("searchbox").press("Enter");
  expect((await warning).message()).toBe(
    "Leave this warm-up? Answers and recordings in this page will be cleared. Download anything you want to keep first.",
  );
  await expect(menu).toBeVisible();
  await menu.getByRole("button", { name: "Close navigation", exact: true }).click();
  accept = true;
  await next.click();
  await expect(page).toHaveURL(/\/prepare\/$/);
  await expect(page.locator(".warmup-voice")).toHaveCount(0);
  expect(await voiceMetric(page, "revoked")).toContain(url);
  expect(await voiceMetric(page, "stopped")).toBe(1);
});

test("duration and byte limits finish bounded recordings", async ({ page }) => {
  await fakeVoice(page);
  await page.clock.install();
  await page.goto("/warmup/");
  await page.getByRole("button", { name: "Record my answer", exact: true }).click();
  await expect(page.getByRole("button", { name: "Stop recording", exact: true })).toBeVisible();
  await page.clock.fastForward(121000);
  await expect(page.locator(".warmup-voice audio")).toBeVisible();
  await expect(
    page.getByText("Recording stopped at the two-minute or file-size limit.", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".warmup-voice-clip")).toContainText("02:00");
  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Record another attempt", exact: true }).click();
  await expect(page.getByRole("button", { name: "Stop recording", exact: true })).toBeVisible();
  await voiceAction(page, "bytes", 16);
  await voiceAction(page, "bytes", 9 * 1024 * 1024);
  await expect(page.locator(".warmup-voice audio")).toBeVisible();
  expect(await voiceMetric(page, "stopped")).toBe(2);
  const downloaded = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download recording", exact: true }).click();
  expect((await readFile((await (await downloaded).path())!)).length).toBeLessThan(8 * 1024 * 1024);
});

test("recording controls and discard checks remain accessible in three languages and both mobile themes", async ({
  page,
}, testInfo) => {
  // Protocol fixtures cover every localized control independently of OS codecs.
  // The native test above separately verifies real encoding, playback and downloads.
  await fakeVoice(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const writes: string[] = [];
  page.on("request", (r) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(r.method())) writes.push(r.url());
  });
  page.on("dialog", (d) => d.dismiss());
  await page.goto("/warmup/");
  await page.locator("#warmup-action").fill("Private multilingual spoken practice text.");
  await page.getByRole("button", { name: "Record my answer", exact: true }).click();
  await expect(page.getByRole("button", { name: "Stop recording", exact: true })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await expect
    .poll(async () => (await page.getByRole("timer").textContent())?.slice(0, 5))
    .not.toBe("00:00");
  await page.getByRole("button", { name: "Stop recording", exact: true }).click();
  await expect(page.locator(".warmup-voice audio")).toBeVisible();
  const card = page.locator(".warmup-voice"),
    src = await card.locator("audio").getAttribute("src");
  for (const [language, locale, heading, download, warning, dark, light] of [
    [
      "EN English",
      "en",
      "Spoken rehearsal",
      "Download recording",
      "Leave this warm-up? Answers and recordings in this page will be cleared. Download anything you want to keep first.",
      "Dark theme",
      "Light theme",
    ],
    [
      "中文 繁體中文",
      "zh-TW",
      "口說自練",
      "下載錄音",
      "要離開這次暖身嗎？此頁面的回答與錄音將會清除，想保留的內容請先下載。",
      "深色主題",
      "淺色主題",
    ],
    [
      "日本語 日本語",
      "ja",
      "声に出して練習",
      "録音をダウンロード",
      "この練習を終了しますか？このページの回答と録音は消去されます。残したい内容は先にダウンロードしてください。",
      "ダークテーマ",
      "ライトテーマ",
    ],
  ]) {
    await page.getByRole("button", { name: language, exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.locator(".breadcrumb strong")).toHaveText(
      locale === "en"
        ? "Interview warm-up"
        : locale === "zh-TW"
          ? "面試暖身"
          : "面接ウォームアップ",
    );
    await expect(card.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    await expect(card.getByRole("link", { name: download, exact: true })).toHaveAttribute(
      "href",
      src!,
    );
    const prompt = page.waitForEvent("dialog");
    await page.locator('.interview-warmup a[href="/prepare/"]').click();
    expect((await prompt).message()).toBe(warning);
    await expect(page.locator("#warmup-action")).toHaveValue(
      "Private multilingual spoken practice text.",
    );
    for (const theme of [dark, light]) {
      await page.getByRole("button", { name: theme, exact: true }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    }
  }
  await card.screenshot({ path: testInfo.outputPath("voice-ja-mobile.png") });
  expect(writes).toEqual([]);
  expect(await voiceMetric(page, "requests")).toBe(1);
  expect(
    await page.evaluate(() =>
      JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }),
    ),
  ).not.toMatch(/Private multilingual|blob:/);
});

test("attempting to leave stops capture even when navigation is cancelled", async ({ page }) => {
  await fakeVoice(page);
  await page.goto("/warmup/");
  await page.getByRole("button", { name: "Record my answer", exact: true }).click();
  await expect(page.getByRole("button", { name: "Stop recording", exact: true })).toBeVisible();
  page.once("dialog", (d) => d.dismiss());
  await page.getByRole("link", { name: "Build my preparation plan", exact: true }).click();
  await expect(page).toHaveURL(/\/warmup\/$/);
  await expect(page.locator(".warmup-voice audio")).toBeVisible();
  expect(await voiceMetric(page, "stopped")).toBe(1);
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Record another attempt", exact: true }).click();
  await expect(page.getByRole("button", { name: "Stop recording", exact: true })).toBeVisible();
  expect(
    await page.evaluate(() => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    }),
  ).toBe(true);
  await expect(page.locator(".warmup-voice audio")).toBeVisible();
  expect(await voiceMetric(page, "stopped")).toBe(2);
});

test("switching career paths stops recording and preserves the original question label", async ({
  page,
}) => {
  await fakeVoice(page);
  await page.goto("/warmup/?path=data-engineering");
  await page.getByRole("button", { name: "Record my answer", exact: true }).click();
  await expect(page.getByRole("button", { name: "Stop recording", exact: true })).toBeVisible();
  await page.locator("#warmup-career").selectOption("ai-design-content");
  await expect(
    page.getByText("Recording stopped because you changed the question.", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".warmup-voice-clip")).toContainText("A daily import failed halfway");
  await expect(page.getByRole("heading", { name: /An AI editor changes/ })).toBeVisible();
  expect(await voiceMetric(page, "stopped")).toBe(1);
});

test("compares only same-question takes and releases each recording separately", async ({
  page,
}) => {
  await fakeVoice(page);
  await page.setViewportSize({ width: 320, height: 760 });
  const writes: string[] = [];
  page.on("request", (r) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(r.method())) writes.push(r.url());
  });
  await page.goto("/warmup/");
  await recordAndStop(page);
  const panel = page.locator(".warmup-voice"),
    audio = panel.locator("audio");
  const original = await audio.getAttribute("src");
  const record = panel.getByRole("button", { name: "Keep this take and record a second one" });
  const stop = panel.getByRole("button", { name: "Stop recording", exact: true });
  await voiceMode(page, "denied");
  await record.click();
  await expect(panel.getByText(/Microphone access or recording is unavailable/)).toBeVisible();
  await expect(audio).toHaveAttribute("src", original!);
  await voiceMode(page, "ok");
  await record.click();
  await stop.click();
  const group = panel.getByRole("group", { name: "Compare two takes" });
  const first = group.getByRole("button").first(),
    second = group.getByRole("button").last();
  await expect(second).toHaveAttribute("aria-pressed", "true");
  const latest = await audio.getAttribute("src");
  expect(latest).not.toBe(original);
  await expect(panel.getByRole("link", { name: "Download second take" })).toHaveAttribute(
    "href",
    latest!,
  );
  await first.click();
  await expect(audio).toHaveAttribute("src", original!);
  await expect(panel.getByRole("link", { name: "Download first take" })).toHaveAttribute(
    "href",
    original!,
  );
  await expect(audio).toHaveCount(1);
  await page.getByRole("button", { name: "中文 繁體中文", exact: true }).click();
  await expect(panel.getByRole("link", { name: "下載第一次錄音" })).toHaveAttribute(
    "href",
    original!,
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect((await new AxeBuilder({ page }).include(".warmup-voice").analyze()).violations).toEqual(
    [],
  );
  await page.getByRole("button", { name: "EN English", exact: true }).click();
  await page.locator("#warmup-question").selectOption("1");
  await expect(record).toHaveCount(0);
  page.once("dialog", (d) => d.dismiss());
  await panel.getByRole("button", { name: "Record the selected question" }).click();
  expect(await voiceMetric(page, "requests")).toBe(3);
  await expect(audio).toHaveAttribute("src", original!);
  await page.locator("#warmup-question").selectOption("0");
  await voiceMode(page, "empty");
  page.once("dialog", (d) => d.accept());
  const retry = panel.getByRole("button", { name: "Record a new second take" });
  await retry.click();
  await stop.click();
  await expect(panel.getByText(/No audio was recorded/)).toBeVisible();
  await second.click();
  await expect(audio).toHaveAttribute("src", latest!);
  await voiceMode(page, "ok");
  page.once("dialog", (d) => d.accept());
  await retry.click();
  await stop.click();
  await expect(second).toHaveAttribute("aria-pressed", "true");
  await expect(audio).not.toHaveAttribute("src", latest!);
  const replacement = await audio.getAttribute("src");
  expect(await voiceMetric(page, "revoked")).toContain(latest);
  expect(await voiceMetric(page, "revoked")).not.toContain(original);
  page.once("dialog", (d) => d.accept());
  await panel.getByRole("button", { name: "Clear second take" }).click();
  await expect(audio).toHaveAttribute("src", original!);
  await expect(group).toHaveCount(0);
  expect(await voiceMetric(page, "revoked")).toContain(replacement);
  await record.click();
  await stop.click();
  await first.click();
  page.once("dialog", (d) => d.accept());
  await panel.getByRole("button", { name: "Clear first take" }).click();
  await expect(group).toHaveCount(0);
  await expect(audio).toBeVisible();
  expect(await voiceMetric(page, "revoked")).toContain(original);
  expect(
    await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage })),
  ).not.toContain("blob:");
  expect(writes).toEqual([]);
});

test("keeps personal questions local and isolated across recordings, exports and revisions", async ({
  page,
}) => {
  await fakeVoice(page);
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url() + " " + (request.postData() ?? "")));
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto("/warmup/");
  const action = page.locator("#warmup-action");
  const choice = page.locator("#warmup-question");
  const field = page.locator("#personal-question");
  const practice = page.getByRole("button", { name: "Practice this question", exact: true });
  const own = "PrivatePrompt478 how did you improve " + "A".repeat(120) + "?";
  const mine = page.getByRole("heading", { name: own, exact: true });
  await action.fill("Original draft");
  await page.getByText("Practice my own question", { exact: true }).click();
  await field.fill("   ");
  await practice.click();
  await expect(field).toBeFocused();
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await field.fill(own);
  await practice.click();
  await expect(mine).toBeFocused();
  await expect(action).toHaveValue("");
  await expect(page.getByRole("button", { name: "Listen to the question" })).toHaveCount(0);
  await action.fill("PersonalAnswer478");
  await recordAndStop(page);
  const audio = page.locator(".warmup-voice audio");
  const firstTake = await audio.getAttribute("src");
  expect(firstTake).toMatch(/^blob:/);
  await page.getByRole("button", { name: "Keep this take and record a second one" }).click();
  await page.getByRole("button", { name: "Stop recording", exact: true }).click();
  await expect(page.getByRole("link", { name: "Download second take" })).toBeVisible();
  const secondTake = await audio.getAttribute("src");
  expect(secondTake).toMatch(/^blob:/);
  expect(secondTake).not.toBe(firstTake);
  const recorded = await choice.inputValue();
  await choice.selectOption("0");
  await expect(action).toHaveValue("Original draft");
  await choice.selectOption(recorded);
  for (const [language, label] of [
    ["中文 繁體中文", "移除此題"],
    ["日本語 日本語", "この質問を削除"],
    ["EN English", "Remove this question"],
  ]) {
    await page.getByRole("button", { name: language, exact: true }).click();
    await expect(page.getByRole("button", { name: label, exact: true })).toBeVisible();
    await expect(mine).toBeVisible();
    await expect(action).toHaveValue("PersonalAnswer478");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download reusable draft (JSON)" }).click();
  const data = await readFile(await (await downloaded).path());
  expect(JSON.parse(data.toString())).toMatchObject({
    kind: "personal",
    version: 3,
    role: null,
    question: own,
    fields: { action: "PersonalAnswer478" },
  });
  expect(data.toString()).not.toContain("Original draft");
  const upload = async () => {
    await page.getByText("Continue a saved answer", { exact: true }).click();
    await page
      .getByLabel("Draft or review file (JSON)")
      .setInputFiles({ name: "answer.json", mimeType: "application/json", buffer: data });
  };
  await upload();
  await expect(page.getByRole("button", { name: "Compare without copying" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue editing this answer" })).toHaveCount(0);
  await page.getByRole("button", { name: "Compare without copying" }).click();
  const remove = page.getByRole("button", { name: "Remove this question", exact: true });
  page.once("dialog", (dialog) => dialog.dismiss());
  await remove.click();
  await expect(mine).toBeVisible();
  // The JSON export also revokes a blob URL on its own timer. Check the actual
  // recordings to avoid counting an unrelated download as a deleted take.
  const revokedTakes = async () => {
    const revoked: string[] = await voiceMetric(page, "revoked");
    return revoked.filter((url) => url === firstTake || url === secondTake).sort();
  };
  expect(await revokedTakes()).toEqual([]);
  page.once("dialog", (dialog) => dialog.accept());
  await remove.click();
  await expect(action).toHaveValue("Original draft");
  await expect(page.locator(".warmup-voice audio")).toHaveCount(0);
  await expect.poll(revokedTakes).toEqual([firstTake, secondTake].sort());
  await upload();
  await page.getByRole("button", { name: "Continue editing this answer" }).click();
  await expect(action).toHaveValue("PersonalAnswer478");
  await expect(mine).toBeFocused();
  expect(
    (await new AxeBuilder({ page }).include(".interview-warmup").analyze()).violations,
  ).toEqual([]);
  expect(
    [
      page.url(),
      ...requests,
      await page.evaluate(() => JSON.stringify([localStorage, sessionStorage])),
    ].join(" "),
  ).not.toMatch(/PrivatePrompt478|PersonalAnswer478/);
});
