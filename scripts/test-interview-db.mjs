import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
// Local-only rehearsal. Every schema and fixture mutation is rolled back.
const migration = await readFile("supabase/migrations/20261201000000_mock_interviews.sql", "utf8");
const extension = await readFile(
  "supabase/migrations/20261201010000_interview_practice.sql",
  "utf8",
);
const checks = await readFile("tests/interview/lifecycle.sql", "utf8");
const result = spawnSync(
  "docker",
  [
    "exec",
    "-i",
    "supabase_db_rolefoundry-identity",
    "psql",
    "-U",
    "postgres",
    "-v",
    "ON_ERROR_STOP=1",
  ],
  { input: `begin;\n${migration}\n${extension}\n${checks}\nrollback;`, encoding: "utf8" },
);
process.stdout.write(result.stdout ?? "");
process.stderr.write(result.stderr ?? "");
process.exitCode = result.status ?? 1;
