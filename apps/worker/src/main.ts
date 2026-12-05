import { fileURLToPath } from "node:url";
import { runWorker } from "./runtime";
const controller = new AbortController(),
  stop = () => controller.abort();
for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, stop);
try {
  const result = await runWorker({
    signal: controller.signal,
    once: process.argv.includes("--once"),
    drain: process.argv.includes("--drain"),
    catalogOnly: process.argv.includes("--catalog-only"),
    documentRoot: fileURLToPath(new URL("../../../", import.meta.url)),
  });
  if (result.failed) process.exitCode = 1;
} catch (error) {
  const configurationError =
    "Worker configuration is missing or invalid; no credentials are printed.";
  console.error(
    error instanceof Error && error.message === configurationError
      ? configurationError
      : "Worker startup failed; no credentials are printed.",
  );
  process.exitCode = 1;
} finally {
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.removeListener(signal, stop);
}
