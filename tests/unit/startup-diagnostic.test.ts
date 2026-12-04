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
