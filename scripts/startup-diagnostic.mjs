/** Only allowlisted categories, SQLSTATE and migration basename leave the private log. */
export function startupDiagnostic(raw) {
  const sqlstate = /\bSQLSTATE(?:\s*:\s*|\s+)([0-9A-Z]{5})\b/.exec(raw)?.[1] ?? null;
  // Normal "Applying migration" progress does not establish a database failure.
  const migrationFailures = raw
    .split(/\r?\n/)
    .filter((line) =>
      /\b(?:failed|unable|could not)\s+(?:to\s+)?(?:apply|run|execute)\s+(?:the\s+)?migration\b|\bmigration(?:\s+\d{14}_[a-z0-9_]+\.sql)?\s+(?:has\s+)?failed\b|\b(?:error|failure)\s+(?:while\s+)?(?:applying|running)\s+(?:the\s+)?migration\b/i.test(
        line,
      ),
    );
  const category =
    sqlstate !== null || migrationFailures.length > 0
      ? "database"
      : /toomanyrequests|pull access denied|failed to pull|registry.*(?:timeout|error)/i.test(raw)
        ? "registry"
        : /unhealthy|not healthy|health check[^\r\n]*(?:failed|failure|timed out)|(?:failed|failure)[^\r\n]{0,40}health check/i.test(
              raw,
            )
          ? "health"
          : /connection refused|network is unreachable|dial tcp|i\/o timeout/i.test(raw)
            ? "network"
            : "unknown";
  const migrations = migrationFailures.flatMap((line) =>
    [...line.matchAll(/\b(\d{14}_[a-z0-9_]+\.sql)\b/g)].map((match) => match[1]),
  );
  return { category, sqlstate, migration: migrations.at(-1) ?? null };
}
