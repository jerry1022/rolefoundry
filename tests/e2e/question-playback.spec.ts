import { expect, test, type Page } from "@playwright/test";
import { fakeVoice, voiceMetric } from "../support/voice-rehearsal";

test.use({ reducedMotion: "reduce" });
async function install(page: Page, remoteOnly = false) {
  await fakeVoice(page);
  await page.addInitScript(
    ({ remoteOnly }) => {
      const events: string[] = [];
      const synth = Object.assign(new EventTarget(), {
        getVoices: () => [
          { lang: "en-US", localService: false },
          { lang: "ja-JP", localService: false },
          ...(remoteOnly
            ? []
            : ["en-GB", "zh_CN", "zh-TW", "ja-JP"].map((lang) => ({ lang, localService: true }))),
        ],
        speak: (request: SpeechSynthesisUtterance) => {
          events.push([request.voice?.localService, request.lang, request.text].join("|"));
        },
        cancel: () => events.push("cancel"),
      });
      Object.defineProperties(window, {
        speechSynthesis: { value: synth, configurable: true },
        SpeechSynthesisUtterance: {
          value: class {
            text: string;
            constructor(text: string) {
              this.text = text;
            }
          },
          configurable: true,
        },
        playbackEvents: { value: events },
      });
    },
    { remoteOnly },
  );
  await page.goto("/warmup/");
  await expect(page.locator(".command-trigger")).toHaveAttribute("aria-keyshortcuts", /Control/);
}
const history = (page: Page) =>
  page.evaluate(() => (window as Window & { playbackEvents?: string[] }).playbackEvents ?? []);

test("plays only the selected prompt with a matching device voice and stops on changes or recording", async ({
  page,
}) => {
  await install(page);
  const text = page.locator("#warmup-action");
  await text.fill("private written answer");
  const english = (await page.locator("#warmup-question option:checked").innerText()).trim();
  const listen = page.getByRole("button", { name: "Listen to the question", exact: true });
  expect(await history(page)).toEqual([]);
  await listen.click();
  expect(await history(page)).toEqual(["true|en-GB|" + english]);
  await page.getByRole("button", { name: "Stop reading", exact: true }).click();
  await listen.click();
  await page.locator("#warmup-question").selectOption("1");
  await expect.poll(async () => (await history(page)).at(-1)).toBe("cancel");
  await page.locator("#warmup-question").selectOption("0");
  await expect(text).toHaveValue("private written answer");
  await page.getByRole("button", { name: "中文 繁體中文", exact: true }).click();
  await page.getByRole("button", { name: "朗讀題目", exact: true }).click();
  expect((await history(page)).at(-1)).toMatch(/^true\|zh-TW\|/);
  await page.getByRole("button", { name: "日本語 日本語", exact: true }).click();
  await page.getByRole("button", { name: "英語で聞く", exact: true }).click();
  expect((await history(page)).at(-1)).toBe("true|en-GB|" + english);
  await page.getByRole("button", { name: "読み上げを停止", exact: true }).click();
  await page.getByRole("button", { name: "質問を読み上げる", exact: true }).click();
  expect((await history(page)).at(-1)).toMatch(/^true\|ja-JP\|/);
  await page.getByRole("button", { name: "EN English", exact: true }).click();
  await listen.click();
  expect(await voiceMetric(page, "requests")).toBe(0);
  await page.getByRole("button", { name: "Record my answer", exact: true }).click();
  await expect(page.getByRole("button", { name: "Stop recording", exact: true })).toBeVisible();
  await expect(listen).toHaveCount(0);
  expect((await history(page)).at(-1)).toBe("cancel");
  await page.getByRole("button", { name: "Stop recording", exact: true }).click();
  await expect(listen).toBeVisible();
  await expect(text).toHaveValue("private written answer");
  expect((await history(page)).join(" ")).not.toContain("private written answer");
});

test("does not fall back to a remote voice or activate the microphone", async ({ page }) => {
  await install(page, true);
  await page.getByRole("button", { name: "Listen to the question", exact: true }).click();
  await expect(page.getByText(/No device voice is available/)).toBeVisible();
  expect(await history(page)).toEqual([]);
  expect(await voiceMetric(page, "requests")).toBe(0);
  await page.locator("#warmup-action").fill("Keep typing");
  await expect(page.locator("#warmup-action")).toHaveValue("Keep typing");
  await page.evaluate(() => {
    const engine = window.speechSynthesis;
    engine.getVoices = () => [{ lang: "en-US", localService: true } as SpeechSynthesisVoice];
    engine.dispatchEvent(new Event("voiceschanged"));
  });
  await expect(page.getByText(/A device voice is ready/)).toBeVisible();
  expect(await history(page)).toEqual([]);
  await page.getByRole("button", { name: "Listen to the question", exact: true }).click();
  expect((await history(page)).at(-1)).toMatch(/^true\|en-US\|/);
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  await expect.poll(async () => (await history(page)).at(-1)).toBe("cancel");
});
