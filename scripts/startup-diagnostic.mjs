/** Only allowlisted categories, SQLSTATE and migration basename leave the private log. */
export function startupDiagnostic(raw) {
  const sqlstate = /\bSQLSTATE\s+([0-9A-Z]{5})\b/.exec(raw)?.[1] ?? null;
  const migrations = [...raw.matchAll(/\b(\d{14}_[a-z0-9_]+\.sql)\b/g)];
  const category = /migration|SQLSTATE/i.test(raw)
    ? "database"
    : /toomanyrequests|pull access denied|failed to pull|registry.*(?:timeout|error)/i.test(raw)
      ? "registry"
      : /unhealthy|health check|not healthy/i.test(raw)
        ? "health"
        : /connection refused|network is unreachable|dial tcp|i\/o timeout/i.test(raw)
          ? "network"
          : "unknown";
  return { category, sqlstate, migration: migrations.at(-1)?.[1] ?? null };
}
