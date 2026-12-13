import { existsSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import { documentRuntimeReady } from "../apps/worker/src/readiness.ts";

const root = realpathSync(".next/standalone");
for (const directory of ["tests", "docs", "out", "supabase/migrations"]) {
  if (existsSync(resolve(root, directory))) {
    throw new Error("Unexpected repository files in the standalone build: " + directory);
  }
}

// Exercise the actual permission-restricted child using only the traced runtime.
// The worker readiness probe generates a synthetic PDF and extracts its text.
await documentRuntimeReady(root, new AbortController().signal);
console.log("Standalone document worker rendered and parsed the readiness PDF.");
