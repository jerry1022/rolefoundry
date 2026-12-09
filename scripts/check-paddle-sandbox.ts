import { checkPaddleSandbox, checkPaddleSandboxHost } from "./lib/paddle-sandbox-preflight";

const argument = process.argv.slice(2);
if (argument.length > 1 || (argument.length === 1 && argument[0] !== "--host-only")) {
  console.error("Usage: npm run billing:check:sandbox -- [--host-only]");
  process.exitCode = 2;
} else {
  const host = checkPaddleSandboxHost(process.env.ROLEFOUNDRY_APP_ORIGIN);
  const checks =
    argument[0] === "--host-only"
      ? await host
      : (await Promise.all([host, checkPaddleSandbox(process.env)])).flat();
  for (const check of checks)
    console.log(`${check.ok ? "PASS" : "FAIL"} ${check.name} — ${check.detail}`);
  if (checks.some((check) => !check.ok)) process.exitCode = 1;
}
