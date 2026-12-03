# One-item delivery checkpoints

User request: finish the remaining work one item at a time, compact after each item,
then continue. This tool environment has no conversation-compaction operation.
Saving this file is a handoff checkpoint, not a claim that compaction occurred.

## Item 1 — parallel interview practice forms

Implementation ready for delivery:

- Three authored question forms in English, Traditional Chinese and Japanese.
- The same five competency IDs and skill mappings, with different scenarios.
- `Practice again` chooses the next form; `Repeat core questions` preserves the
  source form and actual role-specific core prompts. Answers, previous coaching,
  reports and practice progress start empty.
- Language, level and role context are preserved and checked by the database.
- Each session stores its immutable question snapshot. Coaching, reports and
  side-by-side comparisons use the actual snapshot and any frozen custom prompts.
- Per-source/mode idempotency keys survive an unsuccessful response, preventing
  a retry from creating a second session.
- Difficulty is not calibrated. The UI describes formative comparisons without
  claiming an ability score or measured improvement.

Validation: 315 unit tests, typecheck, architecture, docs, theme and 2066-label
i18n checks pass. SQL transaction tests pass ownership, active-source rejection,
mode replay protection, form cycling, snapshot stability and account exports.
Six retake browser cases pass across Chromium/Firefox/WebKit; the wider connected
interview suite also passes (15 cases). The alternate case simulates a lost
successful response and verifies the same request key on retry.

Migration: `20261203030000_interview_retake_forms.sql`. Production rollout and
latest CI/deployment identifiers are recorded in the PR and ignored
`.local/latest-delivery.json` once verified. Do not infer remote success from
these local checks alone.

## Next items

1. Durable background notifications and hosting the remaining worker jobs.
2. Hosted sign-in/inbox verification, real administrator bootstrap, source owner
   binding, first crawler run and reviewed publication.
3. Published DeepLearning.AI course metadata; version-specific LunaRoute recipient
   approval, user consent and the first stored production report.

Latest hosted audit on 2026-12-03: zero profiles, verified users and administrators.
Never fabricate an identity, bypass email verification or invent source permissions.
The configured feed registry alone does not constitute a successful crawl.

Active checkout `/tmp/rolefoundry-interview`, branch `feat/ai-interview`, PR #73.
Do not modify the original checkout's user-owned `.env.example` change. Secrets
remain in ignored files/environment variables and must never be printed.

## Six-item completion goal — background reminders / worker checkpoint

Implemented opt-in private daily email digests, EN/zh-TW/ja preferences and recent
outcomes, durable event deduplication, SMTP pre-DATA retry and ambiguous-delivery
fencing, confirmed-owner checks, fresh follow-up/source validation, exports and
account deletion. Migration `20261203040000_background_notifications.sql` is
applied locally and hosted. SMTP TLS/authentication verified with Brevo; no test
message was sent and inbox receipt remains unverified.

Added `production-worker.yml`: all ten handlers and maintenance run for 230s on
GitHub-hosted Linux every five minutes. `production-worker` environment secrets
are installed and deployment branch restriction is `main`. Schedule requires the
workflow on default `main`; do not claim it runs before merging and observing a
successful actual workflow/presence record. See [operations](BACKGROUND_NOTIFICATIONS.md).

Validation so far: 318 unit tests, SQL lifecycle/retake/notification assertions,
real-stack identity integration, typecheck/i18n (2086 labels)/architecture/docs/theme,
and nine connected career browser cases across three engines. New SQL fixtures
also cover currently visible job changes/new jobs and revoked-source cancellation.

Hosted audit still has zero profiles, verified users, admins, published jobs and
courses. Async owner-login question is pending. No verified identity was forged.
Official DeepLearning.AI pages now fetch HTTP 200 via Node even though the web
reader fails; course metadata review/import can proceed after source review.

## Live course / LunaRoute review checkpoint

- 30 official DeepLearning.AI resources checked with live HTTP 200, structured
  titles, visible durations/levels and SHA-256 proof. The source manifest and
  original editorial practice/mappings are tracked in `data/courses/`.
- An atomic operator content release (not schema migration/test seed) is applied
  to hosted Supabase. Anonymous `PublishedInterviewCourses.list()` verified 30
  available, non-demo courses covering all nine skill IDs. Exact replay was
  rehearsed twice inside a rolled-back local transaction. Catalog feature flag
  is set true for the next production build.
- Fixed the report resource reader to follow all catalog pages with an explicit
  200-resource limit. Total unit count is now 320. Type/i18n (2089 labels),
  architecture/docs and actual public metadata validation pass.
- LunaRoute hosted-model ownership/capabilities rechecked live. Standard hosted
  text-inference retention docs and terms reviewed. Operator approval for only
  `interview:2026-12-01:lunaroute` is applied and audited; it grants no user consent.
  Trilingual consent-screen explanation/provider link added.
- `bootstrap-hosted-owner.mjs` is ready; `--check` currently confirms no verified
  signed-in owner. It never creates/verifies Auth users or forges sessions.
- Latest audit: 1 unverified Auth user, 0 verified users/profiles/admins, 0 published
  jobs, 30 published courses. Owner login and job-content permission questions
  are pending. Public ATS API docs establish retrieval, not a publisher-specific
  republication agreement. Do not invent either a verified identity or rights.
- Background notification/worker commit: `4a95b10`; CI run `47133141464` is live
  (identity and worker-image green; verify browser suite still running at this
  checkpoint). Notification production deployment is `dpl_8RbJ1GtVXbXw2SMr8TNoH4KoJQaJ`.
  Actual default-branch worker activation still needs green-CI merge and observed run.
