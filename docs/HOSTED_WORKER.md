# Durable hosted worker

The public site uses the same ten task handlers as the CLI worker. A bounded HTTP drain allows the existing Supabase database scheduler to wake it every five minutes, rather than relying on unobserved GitHub scheduled events. The GitHub worker remains a fallback; task leases and database provider slots still fence concurrent work.

## Deployment order

1. Run all verification, identity integration and worker image checks. Apply `20261204080000_hosted_worker.sql` from that exact commit with migration history.
2. Preserve existing Supabase, approved feed and LunaRoute policy configuration. Copy the already configured SMTP delivery settings to the same Vercel project and set `ROLEFOUNDRY_SCHEDULED_WORKER_ENABLED=true`. No provider credentials belong in cron commands or request bodies. The deployment requires Node 24+ and Vercel Fluid compute with the route's 300 second maximum duration.
3. Verify an operator-created single-use trigger against `/api/v1/admin/operations/pulse/`, including document readiness. This proves HTTP execution, **not automatic scheduling**.
4. Apply `scripts/operations/install-hosted-worker.sql` as the database operator. It registers a disabled five-minute pg_cron job. Enable it only after the deployed endpoint works, by updating `hosted_worker_schedule.enabled` and `cron.alter_job(..., active := true)` together in a transaction.
5. Observe native `cron.job_run_details` entries, linked dispatch request IDs, pg_net HTTP responses, worker presence and stored task/feed outcomes. A completed operator dispatch does not count as automatic success. The admin-only GET `/api/v1/admin/operations/automation/` reports those distinctions without exposing capability hashes or leases.

## Authority and bounds

Only the database operator can prepare a 32-byte trigger. Its SHA-256 hash is persisted, and the plaintext bearer travels only in pg_net's short-lived queue; database administrators can inspect that transport. It expires after three minutes and can be claimed once. No long-lived Supabase key is stored in the queue. Native provenance comes from the actual cron backend PID and run ID, not a caller-supplied source field.

A global admission lock admits one HTTP worker, with a fenced 270 second lease. Execution is bounded to 230 seconds including document readiness; the worker drains existing work and returns early when idle. It handles at most 100 batches. The HTTP request is awaited, never detached after responding. A separate bounded RPC records completion or failure. Hard platform termination leaves a lease that expires and is reported as expired on the next admission. Completed dispatch history is retained for seven days.

The runtime does not set process exit codes or install process signal handlers; the CLI owns those. Resume processing retains its permission-restricted child process, memory/time/output bounds and credential-free child environment. The deployment explicitly traces child scripts, fonts and installed transitive document library dependencies. A fixed in-memory readiness PDF is rendered and parsed once per warm runtime; it creates no user record, storage object, AI request or notification.

A completed drain means the runner returned successfully, not that every individual task succeeded. Inspect task and feed outcomes separately. Feed publishing remains subject to existing review rules, and source frequency/eligibility is unchanged. Pausing automation requires disabling the schedule row and native cron job; the HTTP feature flag can independently reject all triggers.

## Verification

`tests/identity/hosted-worker.integration.test.ts` uses the production standalone bundle and local fixture database: permission denial, admin diagnostics, expired/replayed/unknown triggers, global admission, fenced completion, real document readiness and real task drain. Startup diagnostics emit only an allowlisted category, SQLSTATE and migration basename; raw startup logs remain private and are never CI artifacts.
