# Durable hosted worker

The public site uses the same ten task handlers as the CLI worker. A bounded HTTP drain allows the existing Supabase database scheduler to wake it every five minutes, rather than relying exclusively on GitHub scheduled events. The GitHub worker remains an hourly, early-draining fallback with manual dispatch; task leases and database provider slots still fence concurrent work.

Run **Production runtime** on the default branch with scope **catalog** to enqueue due approved feeds and drain catalog fetches and imports. This is the default for manual dispatch and uses the existing source schedule and review settings. Use scope **all** to include the scheduled worker's email, document, account, AI and course-link jobs. Inspect the feed run and editorial queue to verify that a particular source completed.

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

## Observed production rollout (2026-12-04)

PR 89 passed all three CI gates (run 47349164486), applied migration 20261204080000 and deployed as merge a45ae81. A genuine operator trigger returned HTTP 200 after deployed document readiness and task drain. Native Supabase cron job 1 then completed at 14:15 and 14:20 UTC: both dispatches match actual cron run IDs, pg_net HTTP 200 responses and stopped worker presence. The second run processed three batches and retrieved the enabled Mistral feed, creating review batch `5f18d6fc-d920-4f76-9467-7998cad4c5b5`. Feed auto-publication and missing-posting closure remain disabled.

GitHub's first observed native schedule also succeeded: run [47348801893](https://github.com/jerry1022/rolefoundry/actions/runs/47348801893), with successful stored Remote OK and Jobicy fetches at 13:57 UTC. The earlier absence of GitHub events is historical, not a current claim that it never runs.

## Optional course-link maintenance

A configured `ROLEFOUNDRY_COURSE_LINK_SOURCES` policy enables one existing lease-fenced
HEAD-only course check when a hosted worker reaches an idle task tick. It shares the request
deadline, takes no task slots and runs after task admission reports an idle tick. The response
adds a minimized `courseChecks` observation count. Missing policy disables it; invalid policy
or source failure cannot fail the primary task worker. See [course link setup](COURSE_LINKS_SETUP.md)
for admission, native/fallback configuration and the separate proof required for automation.

## Employer posting maintenance

At an idle tick, the worker leases the oldest due employer check registered by an administrator.
Apply `20261218191000_batch_ashby_checks.sql` before deploying the batch worker. For Ashby
the same request covers up to 99 more due links on the exact same board. Other providers
return an individual posting. The worker reuses no board data across ticks. Each link
has a separate 45-second lease. Settlement rechecks the current URL, permissions, lease
and visibility, so edits in flight do not overwrite a new association. An ambiguous
board, a partial HTTP response or an unexpected board URL yields an unavailable result.

The worker uses unauthenticated GET requests to fixed provider API hosts, rejects redirects, and
uses a six-second request timeout. Listed postings become due again after 24 hours.
Missing or unavailable results become due after six hours and leave the original
source's state and attribution intact. With migration
`20261218190000_preserve_missing_employer_checks.sql`, an unavailable retry after a
missing result records an audit event and releases the lease while preserving the
missing result and its timestamp. A later listed observation clears the warning.

## Original posting page refresh

Apply `20261218193200_direct_page_refresh.sql` before deploying this worker.
An operator can opt a reviewed Greenhouse or Ashby posting into separate page
checks. This is for direct editorial references that have no enabled feed.
The worker fetches the canonical original HTML page separately from the employer
API and checks the posting ID, employer, title and location. Greenhouse must have
a matching application form. A reviewed two-city option must still appear in the
posting text if its header lists just one city. Ashby must indicate public listing
and no confidentiality restriction. The worker reads bounded JSON literals from
the HTML without executing scripts. It accepts no redirects or additional links.

To enroll one link, verify the current public job and original application page.
Use the reviewed source link ID, published version ID and exact canonical URL as
parameters in an operator database session. Check that the insert returns the
expected row. An existing association is never overwritten.

```sql
insert into public.job_direct_page_checks(source_link_id,version_id,source_url)
select source_link_id, version_id, source_url
from public.catalog_direct_page_candidates
where source_link_id=$1 and version_id=$2 and source_url=$3
on conflict(source_link_id) do nothing
returning source_link_id;
```

Remove the specific row from `job_direct_page_checks` to stop page checks.
Removing the employer check also removes this association. A new version or URL
requires a new review. Check `attempted_at`, `outcome` and `next_check_at` in the
same table to verify actual execution. Page HTML is discarded after inspection.

The full worker processes at most six due links sequentially on idle ticks, up to
once every five minutes. Each GET has a six-second timeout and a 1 MiB response
limit. The whole page-check pass is bounded to 20 seconds. Each lease is valid for
30 seconds. Both claim and settlement require a visible job with an active source,
the same version and target, and a listed employer observation from the previous
168 hours. A manual source update during a lease invalidates that result.

A successful match updates source timestamps and schedules another check after
72 hours. Mismatches retry after 24 hours and unavailable pages after 12 hours.
Both leave previous validation dates untouched. No refresh changes the employer
observation, edits job content, marks a job closed or reopens a source.
