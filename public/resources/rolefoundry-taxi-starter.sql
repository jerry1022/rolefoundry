-- NYC yellow taxi work sample. Use the DuckDB command-line client.
-- Download the Yellow Taxi Trip Records (Parquet) and Taxi Zone Lookup Table (CSV):
-- https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page
-- Keep their original file names next to this script. Edit the month below if needed.
-- Run from that folder: duckdb -batch -bail < rolefoundry-taxi-starter.sql

SET VARIABLE pickup_month = DATE '2026-01-01';
SET VARIABLE trip_file = 'yellow_tripdata_' || strftime(getvariable('pickup_month'), '%Y-%m') || '.parquet';

CREATE TEMP VIEW monthly_pickups AS
SELECT PULocationID AS pickup_zone_id, tpep_pickup_datetime AS pickup_at
FROM read_parquet(getvariable('trip_file'))
WHERE tpep_pickup_datetime >= getvariable('pickup_month')
  AND tpep_pickup_datetime < getvariable('pickup_month') + INTERVAL 1 MONTH;

CREATE TEMP VIEW taxi_zones AS
SELECT LocationID AS zone_id, trim(Borough) AS borough
FROM read_csv('taxi_zone_lookup.csv');

CREATE TEMP VIEW classified_pickups AS
SELECT
    extract(hour FROM trips.pickup_at)::INTEGER AS pickup_hour,
    zones.borough,
    CASE
        WHEN zones.zone_id IS NULL THEN 'unmatched_id'
        WHEN zones.borough IS NULL OR lower(zones.borough) IN ('', 'unknown', 'n/a') THEN 'unknown_borough'
        ELSE 'named_borough'
    END AS zone_status
FROM monthly_pickups AS trips
LEFT JOIN taxi_zones AS zones ON trips.pickup_zone_id = zones.zone_id;

-- Keep this audit with your work sample. A matched ID may still have an unknown borough.
SELECT
    (SELECT count(*) FROM monthly_pickups) AS before_join,
    count(*) AS after_join,
    count(*) FILTER (WHERE zone_status = 'unmatched_id') AS unmatched_id,
    count(*) FILTER (WHERE zone_status = 'unknown_borough') AS unknown_borough
FROM classified_pickups;

SELECT CASE
    WHEN NOT EXISTS (SELECT 1 FROM monthly_pickups) THEN error('No pickups in the selected month.')
    WHEN EXISTS (SELECT 1 FROM taxi_zones GROUP BY zone_id HAVING count(*) > 1)
        THEN error('The zone lookup repeats an ID. Resolve it before comparing trip counts.')
    ELSE 'Join keys are unique.'
END AS validation;

-- Chart counts by hour and borough. Report the excluded rows from the audit.
-- The TLC lookup labels Newark Airport as EWR. Keep it as a separate category.
COPY (
    SELECT borough, pickup_hour, count(*) AS observed_pickups
    FROM classified_pickups
    WHERE zone_status = 'named_borough'
    GROUP BY borough, pickup_hour
    ORDER BY borough, pickup_hour
) TO 'rolefoundry-pickups-by-borough-hour.csv' (HEADER, FORMAT CSV);
