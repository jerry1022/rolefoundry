import { chromium, expect } from "@playwright/test";
import { createServer, request as httpRequest } from "node:http";
import { spawn } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
const env = JSON.parse(await readFile(".local/identity-env.json", "utf8"));
for (const name of ["API_URL", "DB_URL"])
  if (!["127.0.0.1", "localhost"].includes(new URL(env[name]).hostname))
    throw Error("Streaming checks only accept local fixture services");
const target = new URL(env.API_URL);
if (target.protocol !== "http:") throw Error("Only the local HTTP fixture is supported");
let unavailableSummaries = 0;
let failCatalog = false,
  failedCatalogRequests = 0;
let delayed = 0,
  replied = 0,
  log = "",
  child;
// Let the browser restore a saved language before the streamed section arrives.
let catalogGate;
const proxy = createServer((req, res) => {
  // Simulate a deployment without the optional directory projection.
  if (req.url?.startsWith("/rest/v1/rpc/catalog_company_directory")) {
    unavailableSummaries++;
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end("{}");
    return;
  }
  const forward = () => {
    const upstream = httpRequest(
      {
        hostname: target.hostname,
        port: target.port,
        path: req.url,
        method: req.method,
        headers: { ...req.headers, host: target.host },
      },
      (response) => {
        if (req.url?.startsWith("/rest/v1/rpc/catalog_recent_jobs")) replied++;
        res.writeHead(response.statusCode ?? 502, response.headers);
        response.pipe(res);
      },
    );
    upstream.on("error", () => {
      res.writeHead(502);
      res.end();
    });
    req.pipe(upstream);
  };
  if (req.url?.startsWith("/rest/v1/rpc/catalog_recent_jobs")) {
    if (failCatalog) {
      failedCatalogRequests++;
      res.writeHead(503, { "Content-Type": "application/json" });
      res.end("{}");
      return;
    }
    delayed++;
    if (catalogGate) catalogGate.then(forward);
    else setTimeout(forward, 1500);
  } else forward();
});
await new Promise((resolve) => proxy.listen(0, "127.0.0.1", resolve));
const proxyPort = proxy.address().port;
const reservation = createServer();
await new Promise((resolve) => reservation.listen(0, "127.0.0.1", resolve));
const port = reservation.address().port;
await new Promise((resolve) => reservation.close(resolve));
const origin = `http://127.0.0.1:${port}`;
try {
  child = spawn(process.execPath, [".next/standalone/server.js"], {
    detached: process.platform !== "win32",
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      NODE_ENV: "production",
      HOSTNAME: "127.0.0.1",
      PORT: String(port),
      SUPABASE_URL: `http://127.0.0.1:${proxyPort}`,
      SUPABASE_ANON_KEY: env.ANON_KEY,
      SUPABASE_SERVICE_ROLE_KEY: env.SERVICE_ROLE_KEY,
      ROLEFOUNDRY_APP_ORIGIN: origin,
      ROLEFOUNDRY_CATALOG_ENABLED: "true",
      ROLEFOUNDRY_IDENTITY_ENABLED: "true",
    },
  });
  child.stdout.on("data", (chunk) => {
    log += chunk;
  });
  child.stderr.on("data", (chunk) => {
    log += chunk;
  });
  let startupError = false;
  child.on("error", () => {
    startupError = true;
  });
  let ready = false;
  for (let count = 0; count < 50; count++) {
    if (startupError || child.exitCode !== null)
      throw Error("Owned streaming server did not start");
    try {
      if (
        (await fetch(origin + "/api/v1/identity/policies/", { signal: AbortSignal.timeout(1500) }))
          .ok
      ) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (!ready) throw Error("Owned streaming server is unavailable");
  const start = performance.now(),
    response = await fetch(origin + "/", {
      headers: { "User-Agent": "Mozilla/5.0 Chrome/130.0.0.0" },
      signal: AbortSignal.timeout(15000),
    });
  if (!response.ok || !response.body) throw Error("Streaming home unavailable");
  const reader = response.body.getReader(),
    decoder = new TextDecoder();
  let html = "",
    firstHeroMs = null,
    firstExercisesMs = null,
    heroBeforeCatalogReply = false,
    exercisesBeforeCatalogReply = false;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    html += decoder.decode(value, { stream: true });
    if (firstHeroMs === null && html.includes("Find AI roles worth your time.")) {
      firstHeroMs = performance.now() - start;
      heroBeforeCatalogReply = replied === 0;
    }
    if (firstExercisesMs === null && html.includes('id="landing-practice-heading"')) {
      firstExercisesMs = performance.now() - start;
      exercisesBeforeCatalogReply = replied === 0;
    }
  }
  html += decoder.decode();
  if (
    firstHeroMs === null ||
    !heroBeforeCatalogReply ||
    firstExercisesMs === null ||
    !exercisesBeforeCatalogReply ||
    !delayed ||
    !replied ||
    !html.includes("Loading published openings") ||
    !html.includes("Start with an opening.")
  )
    throw Error("The hero or guest exercises waited for the delayed catalog instead of streaming");
  const streamCompletedMs = performance.now() - start;
  const browser = await chromium.launch();
  try {
    for (const [locale, heading] of [
      ["ja", "一つの求人から始めましょう。"],
      ["zh-TW", "先找到一個機會。"],
    ]) {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const gate = Promise.withResolvers();
      catalogGate = gate.promise;
      try {
        await page.addInitScript(
          (value) => localStorage.setItem("rolefoundry.locale.v1", value),
          locale,
        );
        await page.goto(origin + "/", { waitUntil: "commit" });
        const section = page.locator("#openings > section");
        await expect(page.locator("html")).toHaveAttribute("lang", locale, { timeout: 15000 });
        await expect(section).toHaveAttribute("aria-busy", "true");
        gate.resolve();
        await expect(section).toHaveAttribute("aria-busy", "false", { timeout: 15000 });
        await expect(section.locator("h2")).toHaveText(heading);
        await page.waitForLoadState("load");
        const searches = page.locator(".search-highlights");
        await expect(searches.locator("a")).toHaveCount(3);
        await expect(searches.locator("a strong")).toHaveCount(0);
        await expect(searches).toContainText(locale === "ja" ? "リモート求人" : "遠端職缺");
        expect(errors).toEqual([]);
      } finally {
        gate.resolve();
        catalogGate = undefined;
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
  failCatalog = true;
  const unavailable = await fetch(origin + "/", { signal: AbortSignal.timeout(15000) });
  const recovery = await unavailable.text();
  if (
    !unavailable.ok ||
    !failedCatalogRequests ||
    !unavailableSummaries ||
    !recovery.includes("Find AI roles worth your time.") ||
    !recovery.includes('id="landing-practice-heading"') ||
    !recovery.includes("Published roles could not load. Please try again.") ||
    !recovery.includes("Reload catalog")
  )
    throw Error("A failed catalog blocked the public home recovery");
  const proof = {
    observedAt: new Date().toISOString(),
    simulatedCatalogDelayMs: 1500,
    firstHeroMs: Math.round(firstHeroMs),
    firstExercisesMs: Math.round(firstExercisesMs),
    totalMs: Math.round(streamCompletedMs),
    heroBeforeCatalogReply,
    restoredLanguages: ["ja", "zh-TW"],
    exercisesBeforeCatalogReply,
    delayedCatalogRequests: delayed,
    failedCatalogRecovery: true,
    unavailableSummaryRecovery: true,
  };
  await writeFile(".local/home-streaming-proof.json", JSON.stringify(proof, null, 2), {
    mode: 0o600,
  });
  console.log(JSON.stringify(proof));
} finally {
  if (child?.pid) {
    try {
      process.platform === "win32" ? child.kill("SIGTERM") : process.kill(-child.pid, "SIGTERM");
    } catch {}
  }
  proxy.closeAllConnections();
  await new Promise((resolve) => proxy.close(resolve));
  await writeFile(".local/home-streaming-private.log", log, { mode: 0o600 });
}
