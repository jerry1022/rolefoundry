import { chromium, firefox, webkit } from "@playwright/test";

// Environment diagnostics only. Uses an authored oscillator, never getUserMedia,
// physical inputs, application routes, credentials or user content. Full E2E
// assertions remain the release gate; an unavailable codec is reported honestly.
for (const [engine, browserType] of Object.entries({ chromium, firefox, webkit })) {
  const browser = await browserType.launch();
  try {
    const context = await browser.newContext(),
      page = await context.newPage();
    await page.setContent('<button type="button">Start synthetic audio probe</button>');
    await page.evaluate(() => {
      window.audioProbe = new Promise((resolve) => {
        document.querySelector("button").onclick = async () => {
          if (typeof MediaRecorder === "undefined") {
            resolve({ supported: false });
            return;
          }
          let audioContext, oscillator, stream, url;
          try {
            audioContext = new AudioContext();
            oscillator = audioContext.createOscillator();
            const destination = audioContext.createMediaStreamDestination();
            oscillator.connect(destination);
            oscillator.start();
            await audioContext.resume();
            stream = destination.stream;
            const mime = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"].find(
              (t) => MediaRecorder.isTypeSupported(t),
            );
            const recorder = new MediaRecorder(stream, {
              ...(mime ? { mimeType: mime } : {}),
              audioBitsPerSecond: 64000,
            });
            const chunks = [],
              sizes = [];
            recorder.ondataavailable = (e) => {
              chunks.push(e.data);
              sizes.push(e.data.size);
            };
            const stopped = new Promise((r) => {
              recorder.onstop = r;
            });
            recorder.start(1000);
            await new Promise((r) => setTimeout(r, 2500));
            const graph = { state: audioContext.state, time: audioContext.currentTime };
            recorder.stop();
            stream.getTracks().forEach((track) => track.stop());
            await stopped;
            await audioContext.close();
            const blob = new Blob(chunks, { type: recorder.mimeType }),
              element = document.createElement("audio"),
              events = [];
            element.muted = true;
            element.controls = true;
            url = URL.createObjectURL(blob);
            element.src = url;
            document.body.appendChild(element);
            for (const name of [
              "loadedmetadata",
              "canplay",
              "playing",
              "timeupdate",
              "error",
              "ended",
              "waiting",
              "stalled",
            ])
              element.addEventListener(name, () => events.push(name));
            let play = "pending";
            element.play().then(
              () => {
                play = "resolved";
              },
              (e) => {
                play = e.name;
              },
            );
            await new Promise((r) => setTimeout(r, 1200));
            const playback = {
              play,
              time: element.currentTime,
              readyState: element.readyState,
              duration: Number.isFinite(element.duration)
                ? element.duration
                : String(element.duration),
              error: element.error?.code ?? null,
              events,
            };
            element.pause();
            let decoded;
            try {
              const offline = new OfflineAudioContext(1, 48000, 48000),
                data = await offline.decodeAudioData(await blob.arrayBuffer()),
                samples = data.getChannelData(0);
              let peak = 0;
              for (const value of samples) peak = Math.max(peak, Math.abs(value));
              decoded = { duration: data.duration, samples: data.length, peak };
            } catch (e) {
              decoded = { error: e.name };
            }
            resolve({
              supported: true,
              mime: blob.type,
              bytes: blob.size,
              chunks: sizes,
              graph,
              playback,
              decoded,
            });
          } catch (e) {
            resolve({ supported: true, error: e.name });
          } finally {
            stream?.getTracks().forEach((track) => track.stop());
            if (audioContext && audioContext.state !== "closed") void audioContext.close();
            if (url) URL.revokeObjectURL(url);
          }
        };
      });
    });
    await page.getByRole("button").click();
    const result = await page.evaluate(() =>
      Promise.race([
        window.audioProbe,
        new Promise((resolve) => setTimeout(() => resolve({ timedOut: true }), 12000)),
      ]),
    );
    console.log(JSON.stringify({ engine, ...result }));
    await context.close();
  } finally {
    await browser.close();
  }
}
