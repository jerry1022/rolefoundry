import { test, expect, chromium } from "@playwright/test";
import { readFile } from "node:fs/promises";

// This extra pipeline check is Chromium-specific; native encoding/playback with a local
// Web Audio source is separately exercised on all three browser engines.
test("uses the browser microphone API only on request and releases its fake device", async ({
  baseURL,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "chromium" || process.platform !== "linux",
    "Additional native getUserMedia gate targets Linux Chromium. Cross-engine encoding/playback is separately verified without physical microphones.",
  );
  const browser = await chromium.launch({
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  });
  try {
    const context = await browser.newContext({
      baseURL,
      reducedMotion: "reduce",
      permissions: ["microphone"],
    });
    await context.addInitScript(() => {
      const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      const fixture = { requests: 0, streams: [] as MediaStream[] };
      Object.defineProperty(window, "__microphoneFixture", { value: fixture });
      navigator.mediaDevices.getUserMedia = async (constraints) => {
        fixture.requests++;
        const stream = await original(constraints);
        fixture.streams.push(stream);
        return stream;
      };
    });
    const page = await context.newPage();
    await page.goto("/warmup/");
    expect(
      await page.evaluate(
        async () =>
          (await navigator.permissions.query({ name: "microphone" as PermissionName })).state,
      ),
    ).toBe("granted");
    await expect(page.getByRole("button", { name: "Record my answer", exact: true })).toBeEnabled();
    expect(await page.evaluate(() => Reflect.get(window, "__microphoneFixture").requests)).toBe(0);
    await page.getByRole("button", { name: "Record my answer", exact: true }).click();
    await expect(page.getByRole("button", { name: "Stop recording", exact: true })).toBeVisible();
    const labels = await page.evaluate(() =>
      Reflect.get(window, "__microphoneFixture").streams.flatMap((stream: MediaStream) =>
        stream.getTracks().map((track) => track.label),
      ),
    );
    expect(labels.length).toBeGreaterThan(0);
    expect(labels.every((label: string) => /fake/i.test(label))).toBe(true);
    await expect
      .poll(async () => (await page.getByRole("timer").textContent())?.slice(0, 5))
      .not.toBe("00:00");
    await page.getByRole("button", { name: "Stop recording", exact: true }).click();
    await expect(page.locator(".warmup-voice audio")).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() =>
          Reflect.get(window, "__microphoneFixture").streams.every((stream: MediaStream) =>
            stream.getTracks().every((track) => track.readyState === "ended"),
          ),
        ),
      )
      .toBe(true);
    expect(await page.evaluate(() => Reflect.get(window, "__microphoneFixture").requests)).toBe(1);
    const downloading = page.waitForEvent("download");
    await page.getByRole("link", { name: "Download recording", exact: true }).click();
    const bytes = await readFile((await (await downloading).path())!);
    expect(bytes.length).toBeGreaterThan(100);
    expect(bytes.subarray(0, 4).toString("hex")).toBe("1a45dfa3");
  } finally {
    await browser.close();
  }
});
