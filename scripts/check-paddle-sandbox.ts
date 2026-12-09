import {
  checkPaddleHost,
  checkPaddleLiveOffer,
  checkPaddleLiveReadiness,
  checkPaddleLiveWebhook,
  checkPaddleSandbox,
} from "./lib/paddle-sandbox-preflight";

const environment = process.env;
const origin = environment.ROLEFOUNDRY_APP_ORIGIN;
const checksByMode = {
  "--host-only": () => checkPaddleHost(origin),
  "--live-readiness": () => checkPaddleLiveReadiness(environment),
  "--live-offer": () => checkPaddleLiveOffer(environment),
  "--live-webhook": async () =>
    (await Promise.all([checkPaddleHost(origin), checkPaddleLiveWebhook(environment)])).flat(),
  "": async () =>
    (await Promise.all([checkPaddleHost(origin), checkPaddleSandbox(environment)])).flat(),
} as const;

const args = process.argv.slice(2);
const mode = args[0] ?? "";
if (args.length > 1 || !Object.hasOwn(checksByMode, mode)) {
  console.error(
    "Use npm run billing:check:live, billing:check:live-offer, billing:check:live-webhook or billing:check:sandbox -- [--host-only].",
  );
  process.exitCode = 2;
} else {
  const checks = await checksByMode[mode as keyof typeof checksByMode]();
  for (const check of checks)
    console.log(`${check.ok ? "PASS" : "FAIL"} ${check.name} — ${check.detail}`);
  if (checks.some((check) => !check.ok)) process.exitCode = 1;
}
