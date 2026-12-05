import type { Page } from "@playwright/test";
export async function fakeVoice(page: Page, options: { unsupported?: boolean } = {}) {
  await page.addInitScript(({ unsupported }) => {
    let latest: Recorder | null = null;
    const fixture = {
      mode: "ok" as "ok" | "denied" | "pending" | "constructor-error" | "empty" | "placeholder",
      requests: 0,
      started: 0,
      stopped: 0,
      streams: 0,
      urls: [] as string[],
      revoked: [] as string[],
      pending: [] as Array<(stream: MediaStream) => void>,
      resolve() {
        fixture.pending.shift()?.(stream());
      },
      bytes(n: number) {
        latest?.ondataavailable?.({ data: new Blob([new Uint8Array(n)], { type: "audio/webm" }) });
      },
      fail() {
        if (!latest) return;
        const target = latest;
        target.state = "inactive";
        target.onerror?.();
        queueMicrotask(() => {
          target.ondataavailable?.({
            data: new Blob(["partial authored fixture"], { type: target.mimeType }),
          });
          target.onstop?.();
        });
      },
    };
    function stream() {
      fixture.streams++;
      let live = true;
      return {
        getTracks: () => [
          {
            stop() {
              if (live) {
                live = false;
                fixture.stopped++;
              }
            },
          },
        ],
      } as unknown as MediaStream;
    }
    class Recorder {
      static isTypeSupported() {
        return true;
      }
      state: "inactive" | "recording" = "inactive";
      mimeType = "audio/webm";
      ondataavailable: ((event: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor() {
        if (fixture.mode === "constructor-error")
          throw new DOMException("Authored encoder failure", "NotSupportedError");
        latest = this;
      }
      start() {
        this.state = "recording";
        fixture.started++;
      }
      stop() {
        this.state = "inactive";
        queueMicrotask(() => {
          const parts =
            fixture.mode === "empty"
              ? []
              : fixture.mode === "placeholder"
                ? [new Uint8Array([0])]
                : ["authored voice protocol fixture"];
          this.ondataavailable?.({ data: new Blob(parts, { type: this.mimeType }) });
          this.onstop?.();
        });
      }
    }
    Object.defineProperty(window, "__voiceFixture", { value: fixture });
    Object.defineProperty(window, "MediaRecorder", {
      configurable: true,
      value: unsupported ? undefined : Recorder,
    });
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: async () => {
          fixture.requests++;
          if (fixture.mode === "denied")
            throw new DOMException("Authored permission denial", "NotAllowedError");
          if (fixture.mode === "pending")
            return new Promise<MediaStream>((resolve) => fixture.pending.push(resolve));
          return stream();
        },
      },
    });
    const create = URL.createObjectURL.bind(URL),
      revoke = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = (blob) => {
      const url = create(blob);
      fixture.urls.push(url);
      return url;
    };
    URL.revokeObjectURL = (url) => {
      fixture.revoked.push(url);
      revoke(url);
    };
  }, options);
}
export async function nativeSyntheticVoice(page: Page) {
  await page.addInitScript(() => {
    const streams: MediaStream[] = [];
    const cleanup: Array<() => void> = [];
    let latestAudio: AudioContext | null = null;
    const fixture = {
      requests: 0,
      encodedBytes: 0,
      get audioTime() {
        return latestAudio?.currentTime ?? 0;
      },
      get audioState() {
        return latestAudio?.state ?? "not-started";
      },
      get stopped() {
        return streams.filter((stream) =>
          stream.getTracks().every((track) => track.readyState === "ended"),
        ).length;
      },
    };
    Object.defineProperty(window, "__voiceFixture", { value: fixture });
    // Observe the native encoder without replacing it. Release the Web Audio
    // graph only after final dataavailable/stop, not while it is still flushing.
    if (typeof MediaRecorder !== "undefined") {
      const nativeStart = MediaRecorder.prototype.start;
      MediaRecorder.prototype.start = function (timeslice?: number) {
        this.addEventListener("dataavailable", (event) => {
          fixture.encodedBytes += event.data.size;
        });
        this.addEventListener("stop", () => cleanup.splice(0).forEach((stop) => stop()), {
          once: true,
        });
        return nativeStart.call(this, timeslice);
      };
    }
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: async () => {
          fixture.requests++;
          const audio = new AudioContext(),
            oscillator = audio.createOscillator(),
            destination = audio.createMediaStreamDestination();
          oscillator.connect(destination);
          oscillator.start();
          latestAudio = audio;
          await audio.resume();
          streams.push(destination.stream);
          cleanup.push(() => {
            oscillator.stop();
            void audio.close();
          });
          return destination.stream;
        },
      },
    });
  });
}
export const voiceMetric = (page: Page, field: string) =>
  page.evaluate((field) => Reflect.get(window, "__voiceFixture")[field], field);
export const voiceMode = (page: Page, mode: string) =>
  page.evaluate((mode) => {
    Reflect.get(window, "__voiceFixture").mode = mode;
  }, mode);
export const voiceAction = (page: Page, name: string, value?: number) =>
  page.evaluate(
    ({ name, value }) => {
      Reflect.get(window, "__voiceFixture")[name](value);
    },
    { name, value },
  );
