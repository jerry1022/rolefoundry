import {
  checkPaddleLiveOffer,
  checkPaddleLiveReadiness,
  checkPaddleSandbox,
  checkPaddleSandboxHost,
} from "./lib/paddle-sandbox-preflight";

const argument = process.argv.slice(2);
const mode = argument[0];
if (
  argument.length > 1 ||
  (mode && mode !== "--host-only" && mode !== "--live-readiness" && mode !== "--live-offer")
) {
  console.error(
    "Use npm run billing:check:live, npm run billing:check:live-offer or npm run billing:check:sandbox -- [--host-only].",
  );
  process.exitCode = 2;
} else {
  const checks =
    mode === "--live-readiness"
      ? await checkPaddleLiveReadiness(process.env)
      : mode === "--live-offer"
        ? await checkPaddleLiveOffer(process.env)
        : (
            await Promise.all([
              checkPaddleSandboxHost(process.env.ROLEFOUNDRY_APP_ORIGIN),
              mode === "--host-only" ? [] : checkPaddleSandbox(process.env),
            ])
          ).flat();
  for (const check of checks)
    console.log(`${check.ok ? "PASS" : "FAIL"} ${check.name} — ${check.detail}`);
  if (checks.some((check) => !check.ok)) process.exitCode = 1;
}
