import {
  checkPaddleHost,
  checkPaddleLiveLaunch,
  checkPaddleLiveOffer,
  checkPaddleLiveReadiness,
  checkPaddleLiveWebhook,
  checkPaddleSandbox,
} from "./lib/paddle-sandbox-preflight";

const environment = process.env;
const origin = environment.ROLEFOUNDRY_APP_ORIGIN;
const checksByMode = {
  "--host-only": () => checkPaddleHost(origin),
  "--live-launch": () => checkPaddleLiveLaunch(environment),
  "--live-readiness": () => checkPaddleLiveReadiness(environment),
  "--live-offer": () => checkPaddleLiveOffer(environment),
  "--live-webhook": async () =>
    (await Promise.all([checkPaddleHost(origin), checkPaddleLiveWebhook(environment)])).flat(),
  "": async () =>
    (await Promise.all([checkPaddleHost(origin), checkPaddleSandbox(environment)])).flat(),
} as const;

const args = process.argv.slice(2);
const mode = args[0] ?? "";
const json = mode === "--live-launch" && args.length === 2 && args[1] === "--json";
if ((args.length > 1 && !json) || !Object.hasOwn(checksByMode, mode)) {
  console.error(
    "Use billing:check:live-launch -- [--json], billing:check:live, billing:check:live-offer, billing:check:live-webhook or billing:check:sandbox -- [--host-only].",
  );
  process.exitCode = 2;
} else {
  const checks = await checksByMode[mode as keyof typeof checksByMode]();
  const ok = checks.every((check) => check.ok);
  if (json) {
    console.log(JSON.stringify({ ok, checks }));
  } else {
    for (const check of checks)
      console.log(`${check.ok ? "PASS" : "FAIL"} ${check.name} — ${check.detail}`);
  }
  if (!ok) process.exitCode = 1;
}
