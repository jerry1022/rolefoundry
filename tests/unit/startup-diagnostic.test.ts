import { test, expect } from "vitest";
import { startupDiagnostic } from "../../scripts/startup-diagnostic.mjs";
test("startup diagnostics disclose only fixed category and safe migration/sqlstate", () => {
  const secret = "eyJhbGciOiJIUzI1NiJ9.private.token";
  const result = startupDiagnostic(
    `password=${secret} Applying migration 20261204080000_hosted_worker.sql failed SQLSTATE 42501`,
  );
  expect(result).toEqual({
    category: "database",
    sqlstate: "42501",
    migration: "20261204080000_hosted_worker.sql",
  });
  expect(JSON.stringify(result)).not.toContain(secret);
  expect(startupDiagnostic(`failed to pull registry image password=${secret}`).category).toBe(
    "registry",
  );
  expect(startupDiagnostic(secret)).toEqual({
    category: "unknown",
    sqlstate: null,
    migration: null,
  });
});
const progress = "Applying migration 20261204130000_private_external_applications.sql...\n";
test.each([
  ["supabase_auth container is not healthy: health check failed", "health"],
  ["health check timed out", "health"],
  ["failed to pull registry image: toomanyrequests", "registry"],
  ["dial tcp: connection refused", "network"],
  ["Waiting for health checks...", "unknown"],
  ["No diagnostic details available", "unknown"],
])("does not blame completed migrations for later startup output: %s", (failure, category) => {
  expect(startupDiagnostic(progress + failure)).toEqual({
    category,
    sqlstate: null,
    migration: null,
  });
});
test("keeps SQLSTATE evidence without attributing an earlier migration as the failing file", () => {
  expect(startupDiagnostic(progress + "ERROR: permission denied (SQLSTATE: 42501)")).toEqual({
    category: "database",
    sqlstate: "42501",
    migration: null,
  });
  expect(startupDiagnostic("SQLSTATE is unavailable\nWaiting for health checks")).toEqual({
    category: "unknown",
    sqlstate: null,
    migration: null,
  });
});
test("names only explicitly failed migration files and never copies raw error or credential text", () => {
  const secret = "synthetic-password-private-token";
  const result = startupDiagnostic(
    progress + `Failed to apply migration 20261204080000_hosted_worker.sql password=${secret}`,
  );
  expect(result).toEqual({
    category: "database",
    sqlstate: null,
    migration: "20261204080000_hosted_worker.sql",
  });
  expect(JSON.stringify(result)).not.toContain(secret);
  expect(startupDiagnostic(progress + "Unable to apply migration")).toEqual({
    category: "database",
    sqlstate: null,
    migration: null,
  });
});
