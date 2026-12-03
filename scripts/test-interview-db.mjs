import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
// Local-only rehearsal. Existing schemas are retained; all fixtures and any
// pending feature migrations are rolled back. Never targets a remote database.
const migrations = [
  ["20261201000000_mock_interviews.sql", "to_regclass('public.interview_sessions') is null"],
  [
    "20261201010000_interview_practice.sql",
    "not exists(select 1 from information_schema.columns where table_schema='public' and table_name='interview_sessions' and column_name='practice')",
  ],
  [
    "20261203000000_interview_coaching.sql",
    "not exists(select 1 from information_schema.columns where table_schema='public' and table_name='interview_sessions' and column_name='coaching')",
  ],
  ["20261203010000_profile_showcase.sql", "to_regclass('public.profile_showcases') is null"],
  [
    "20261203020000_interview_coaching_allowance.sql",
    "not exists(select 1 from public.quota_policies where feature='interview' and effective_from='2026-11-30T00:00:00Z')",
  ],
  [
    "20261203030000_interview_retake_forms.sql",
    "not exists(select 1 from information_schema.columns where table_schema='public' and table_name='interview_sessions' and column_name='question_set')",
  ],
  [
    "20261203040000_background_notifications.sql",
    "to_regclass('public.notification_preferences') is null",
  ],
];
let input = "begin;\n";
for (const [file, condition] of migrations)
  input += `select ${condition} as needed \\gset\n\\if :needed\n${await readFile(`supabase/migrations/${file}`, "utf8")}\n\\endif\n`;
input += await readFile("tests/interview/lifecycle.sql", "utf8");
input +=
  "\n" +
  (await readFile("tests/interview/career-workspace.sql", "utf8")) +
  "\n" +
  (await readFile("tests/interview/retakes.sql", "utf8")) +
  "\n" +
  (await readFile("tests/interview/notifications.sql", "utf8")) +
  "\nrollback;";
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
  { input, encoding: "utf8" },
);
process.stdout.write(result.stdout ?? "");
process.stderr.write(result.stderr ?? "");
process.exitCode = result.status ?? 1;
