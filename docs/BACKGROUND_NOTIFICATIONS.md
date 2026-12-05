# Background reminders and production worker

Email digests are explicitly opt-in at `/workspace/#email-reminders`. Preferences,
event identities and delivery outcomes are durable PostgreSQL records. Settings
derive their owner from the verified session; callers cannot supply recipients.
Digests go only to the current confirmed Auth address of an active profile.
They contain counts and links, never application notes, follow-up titles,
interview answers or report content. English, Traditional Chinese and Japanese
are supported; saving preferences stores the current interface language.

## Reminder facts and delivery

- Follow-ups use incomplete saved dates within 24 hours or overdue by at most
  seven days. Job expiry dates are not represented as application deadlines.
- Tracked-job changes compare the stored application snapshot to the currently
  visible version. New-role notices cover real published catalog entries since
  opt-in. Saved-search email alerts are a separate, optional choice in the same
  preferences panel. Select any of your named Radar searches to receive the count of
  newly published matches in the daily digest instead of the all-roles count.
  The worker uses the same matcher as Radar against up to the 500 newest candidate
  postings in the trailing seven days. A job matching more than one search appears
  once. Messages carry only the count and a link back to Radar.
- Each selected search starts at its own opt-in time. Before SMTP, delivery rechecks
  the exact owner subscriptions, search filters, published version, active real source
  and the 168-hour window for searches that require recent source validation.
  Removing or editing a search invalidates its earlier results, and changing email
  settings cancels queued or claimed messages for regeneration.
- Each digest contains at most 100 distinct events. Large backlogs are batched;
  new jobs and follow-ups have a seven-day relevance window. Preparation considers
  at most 50 due owners per pass and schedules another check after an hour if no
  message is sent. Normal summaries are separated by 24 hours after acceptance.
- Each event has a unique owner/kind/subject/version identity. Rescheduling a
  follow-up creates a new identity. Source visibility, completion, preferences,
  active ownership and confirmed email are rechecked immediately before SMTP.
  Preference edits cancel queued/claimed snapshots. Work already submitted to
  SMTP cannot be recalled.
- Claims expire after two minutes. A crash before SMTP can recover. A crash or
  timeout during SMTP is `unknown` and is not automatically resent. Known
  pre-DATA failures retry after 15 minutes, at most three attempts. Stable
  Message-ID supplements database deduplication; SMTP is not exactly once.
- `accepted` means the SMTP server accepted the message, not proof of inbox
  delivery. Recent outcomes are visible in settings. Unknown/failed outcomes
  remain visible for investigation. A shared 200-message daily UTC digest cap
  leaves capacity for authentication on the configured 300/day Brevo plan;
  external use of that SMTP account can still consume its quota.
- Exports include preferences and notification history, excluding claim tokens.
  Account deletion cascades notification records and immediately blocks claims.

## Hosted execution

`.github/workflows/production-runtime.yml` requests the complete independent
worker on GitHub-hosted Linux every five minutes, offset from the hour, and on
manual dispatch. This replaces the legacy `production-worker.yml` registration,
which accepted manual runs but produced no native scheduled events during the
2026-12-04 verification. Renaming/re-registering is a recovery attempt; automatic
execution remains unverified until a real `schedule` run and stored worker
presence are observed. Each process runs for 230 seconds and then uses the normal graceful
shutdown path. This is recurring bounded processing, not an always-on process
or a guarantee of five-minute latency. GitHub schedules can be delayed/dropped;
public-repository schedules can be disabled after prolonged inactivity. Inspect
the workflow and administrator worker coverage/ready-age diagnostics when work
is late. The durable task queue retains delayed work between invocations.

The workflow must exist on default branch `main` for schedules to run. Its
`production-worker` environment permits only `main`. Secrets are environment
secrets, never repository files or workflow inputs: Supabase URL/service key,
approved feed definitions, reviewed AI policy, LunaRoute key, SMTP login and
SMTP password. Normal pull-request CI has no access to them. The worker performs
all ten existing task kinds, invalidation, account/resume cleanup, analysis
sweeps, feed scheduling and email delivery. Existing provider-purpose consent
and source/owner validation remain authoritative. Disabled AI routes keep their
existing deterministic behavior; hosting does not silently enable them.

`ROLEFOUNDRY_NOTIFICATIONS_ENABLED=true` requires valid SMTP configuration at
startup. `SMTP_HOST`, `SMTP_PORT` (587 or 465), `SMTP_USER`, `SMTP_PASSWORD`,
`SMTP_FROM`, and an HTTPS `ROLEFOUNDRY_APP_ORIGIN` are server-only settings.
TLS certificate validation remains enabled. SMTP operations and storage RPCs
have bounded deadlines. Set `WORKER_RUN_MILLISECONDS` (5,000–600,000) for a bounded
run; omit it for a container host's continuous worker. No new paid hosting is
required for the configured public repository. Vercel's daily catalog-only
cron remains a separate fallback; database leases prevent duplicate task writes.

## Validation and release evidence

Run `node scripts/test-interview-db.mjs`, the career-workspace identity integration
test, `npm test`, and connected `career-connected.spec.ts` browser cases. SQL
fixtures roll back and cover opt-in, strict input, owner separation, revisions,
duplicate preparation/claims, fresh completion checks, retry, pre-SMTP recovery,
ambiguous SMTP fencing, export and deletion. The browser case saves opt-in,
reloads, and disables it. SMTP TLS/authentication can be verified without sending
a message; actual inbox receipt remains a separate owner confirmation.

The production migration is `20261203040000_background_notifications.sql`.
Deploy `20261205180000_radar_search_notifications.sql` before releasing the saved-search
controls and delivery worker, after the named Radar search migrations. Older workers can
process ordinary digests during rollout. Their claim function leaves saved-search digests
for workers capable of including the match count.
Release new Radar filter controls together with their matching worker. The current worker
skips individual saved searches whose filter format it cannot interpret.
Latest actual CI/deployment/workflow evidence belongs in `CONTINUATION.md` and
the PR. Code existence, SMTP authentication and a green empty-queue run are not
proof that a real user's digest reached their inbox.
