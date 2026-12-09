import { checkPaddleSandbox } from "./lib/paddle-sandbox-preflight";

const checks = await checkPaddleSandbox(process.env);
for (const check of checks)
  console.log(`${check.ok ? "PASS" : "FAIL"} ${check.name} — ${check.detail}`);
if (checks.some((check) => !check.ok)) process.exitCode = 1;
