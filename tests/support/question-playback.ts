import type { Page } from "@playwright/test";

export async function fakePlayback(page: Page, remoteOnly = false) {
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
}

export const playbackHistory = (page: Page) =>
  page.evaluate(() => (window as Window & { playbackEvents?: string[] }).playbackEvents ?? []);
