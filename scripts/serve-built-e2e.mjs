import { cp } from "node:fs/promises";
import { spawn } from "node:child_process";
const port = Number(process.argv[2] || "3100");
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error("Invalid E2E port.");
await cp("public", ".next/standalone/public", { recursive: true });
await cp(".next/static", ".next/standalone/.next/static", { recursive: true });
const server = spawn(process.execPath, [".next/standalone/server.js"], {
  stdio: "inherit",
  env: { ...process.env, HOSTNAME: "127.0.0.1", PORT: String(port) },
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
server.on("exit", (code) => {
  process.exitCode = code ?? 1;
});
