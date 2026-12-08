type Order = { id: string; version: number; units: number };
export type ReplayStrategy = "append" | "overwrite" | "versioned";

export const existingOrders: readonly Order[] = [
  { id: "A101", version: 3, units: 12 },
  { id: "A102", version: 1, units: 8 },
];

export const replayEvents: readonly Order[] = [
  { id: "A101", version: 4, units: 15 },
  { id: "A103", version: 1, units: 6 },
  { id: "A101", version: 4, units: 15 },
  { id: "A102", version: 0, units: 5 },
  { id: "A101", version: 3, units: 12 },
];

export function applyReplayBatch(current: readonly Order[], strategy: ReplayStrategy) {
  if (strategy === "append") return [...current, ...replayEvents];
  const orders = new Map(current.map((order) => [order.id, order]));
  for (const incoming of replayEvents) {
    const stored = orders.get(incoming.id);
    if (strategy === "overwrite" || !stored || incoming.version > stored.version)
      orders.set(incoming.id, incoming);
  }
  return [...orders.values()];
}

export function pipelineReplaySql() {
  const values = (orders: readonly Order[]) =>
    orders.map(({ id, version, units }) => `('${id}', ${version}, ${units})`).join(",\n  ");
  const apply = `INSERT INTO replay_orders (id, version, units)
VALUES
  ${values(replayEvents)}
ON CONFLICT(id) DO UPDATE SET version = excluded.version, units = excluded.units
WHERE excluded.version > replay_orders.version;`;

  return `-- RoleFoundry fictional order feed. Run with sqlite3 :memory: < rolefoundry-pipeline-replay.sql
-- An order ID has one authoritative record per version.
CREATE TEMP TABLE replay_orders (
  id TEXT PRIMARY KEY,
  version INTEGER NOT NULL,
  units INTEGER NOT NULL
);
INSERT INTO replay_orders VALUES
  ${values(existingOrders)};

-- First delivery of the batch.
${apply}
SELECT 'first delivery' AS stage, COUNT(*) AS rows, SUM(units) AS units FROM replay_orders;

-- The same batch arrives after a retry.
${apply}
SELECT 'replay' AS stage, COUNT(*) AS rows, SUM(units) AS units FROM replay_orders;
SELECT id, version, units FROM replay_orders ORDER BY id;
`;
}
