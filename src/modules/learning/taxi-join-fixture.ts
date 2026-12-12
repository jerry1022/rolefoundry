// Fictional data shared by the downloadable DuckDB starter and its reference query.
export const pickupZones = [3, 3, 7, 99, null, 8] as const;
export const boroughs = [
  [3, "Queens"],
  [7, "Unknown"],
  [8, "Brooklyn"],
] as const;

export const taxiJoinFixture = `-- RoleFoundry fictional taxi join fixture
-- Run in DuckDB, then write your own audit query.
CREATE TEMP TABLE fixture_pickups AS
SELECT * FROM (VALUES
  ${pickupZones.map((zone, i) => `(${i + 1}, ${zone ?? "NULL"})`).join(", ")}
) AS trips(trip_id, pickup_zone_id);

CREATE TEMP TABLE fixture_zones AS
SELECT * FROM (VALUES
  ${boroughs.map(([id, name]) => `(${id}, '${name}')`).join(", ")}
) AS zones(zone_id, borough);
`;

export const duplicateTaxiZone = "INSERT INTO fixture_zones VALUES (3, 'Queens');";

export const taxiJoinReference = `WITH joined AS (
  SELECT pickups.trip_id,
    CASE
      WHEN zones.zone_id IS NULL THEN 'unmatched_id'
      WHEN zones.borough IS NULL
        OR lower(trim(zones.borough)) IN ('', 'unknown', 'n/a') THEN 'unknown_borough'
      ELSE 'named_borough'
    END AS zone_status
  FROM fixture_pickups AS pickups
  LEFT JOIN fixture_zones AS zones
    ON pickups.pickup_zone_id = zones.zone_id
)
SELECT
  (SELECT count(*) FROM fixture_pickups) AS before_join,
  count(*) AS after_join,
  count(*) FILTER (WHERE zone_status = 'unmatched_id') AS unmatched_id,
  count(*) FILTER (WHERE zone_status = 'unknown_borough') AS unknown_borough
FROM joined;`;

export const taxiJoinChecks = {
  before_join: 6,
  after_join: 6,
  unmatched_id: 2,
  unknown_borough: 1,
  duplicate_after_join: 8,
} as const;
