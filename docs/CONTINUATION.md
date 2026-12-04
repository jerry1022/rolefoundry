# One-item delivery checkpoints

## Current six-item goal status (2026-12-03)

Active checkout is still `/tmp/rolefoundry-interview`; current branch is now
`feat/approved-remoteok-source`. PRs #73 and #74 are merged. Their complete CI runs
`47133141464` and `47136436780` are green. Production has the notification UI,
30 published course references and trilingual LunaRoute consent disclosure.
Public production course API verified 30 resources across two pages; mobile
load-more and zh-TW/ja layouts pass. Latest inspected production deployment:
`dpl_HekcvfiaoXzAajnZaoHBneE9p4bb` (main can also deploy the identical merged code).

The full main-only GitHub worker workflow is active. Real hosted dispatch
`47136304561` succeeded, with all ten task kinds observed in Supabase as active,
then stopped after 230s and no service-error log events. This is bounded recurring
execution, not always-on hosting. An actual automatic schedule trigger still
needs observation. The feed environment secret was minified after the first run
to avoid GitHub masking each JSON brace as a multiline-secret fragment.

Owner audit remains: invitation available, one unverified Auth user, zero verified
signed-in owners/profiles/admins, zero personal interview consents or reports.
Two async user questions are pending (owner sign-in; rights for the original three
ATS boards). The connected Gmail account is different and a tightly scoped search
found no forwarded owner verification mail. Do not forge an Auth confirmation or
grant personal consent to manufacture a successful end-to-end result.

A new alternative source has explicit public aggregator instructions: Remote OK.
The adapter, manifest, policy review and operator source preparation are being
delivered in this branch. Real SafeFeedReader retrieved 100 postings; classification
with the live public dictionary yields six candidates. Hosted source/settings are
prepared, disabled and ownerless: no stored crawl or publication is claimed.
See [Remote OK deployment order](REMOTEOK_SOURCE_SETUP.md). **Do not add its new
adapter ID to production feed environment definitions until compatible web AND
default-branch worker code are deployed.** Then owner binding/first crawl/review
still requires the real signed-in administrator. The three ATS boards stay pending
their documented rights; Remote OK does not grant rights to those boards.

Current code validation is 324 unit tests (including four Remote OK cases), type,
architecture and i18n checks. New Remote OK branch CI/deploy identifiers belong in
the PR and ignored `.local/latest-delivery.json` after actual verification.

Remaining real goal work: finish this source's code/registry rollout, observe a
scheduled worker event, complete genuine owner sign-in/admin bootstrap, bind and
crawl/review/publish authorized sources, verify actual inbox delivery and create
the first owner-consented stored interview report. The six-item goal is active;
do not mark it achieved from these implementation and probe results alone.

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


## Five-item production verification — 2026-12-04

Four requirements now have real production evidence:

- Owner completed the normal received-email OTP flow, activated a profile and
  passed trusted administrator bootstrap. Auth/session readback confirms admin.
- Remote OK owned run `9b230d17-6205-4ecb-b1db-1a497b8977de` succeeded,
  producing stored review batch `7c600d46-389d-40b3-8fe3-b538d9120bb6`.
  Two reviewed jobs were published with named source credit/canonical URLs;
  one incomplete candidate remains pending. Hourly retrieval is enabled,
  automatic publication and missing-posting closure remain disabled.
- Interview `283e4a88-ff1f-404e-8aca-8327f50cf43f` is completed with a stored
  LunaRoute report, five answer-grounded reviews, two-week practice plan and
  three published DeepLearning.AI references. Answers are explicitly hypothetical
  functional-verification practice, not the owner's claimed experience. Report
  readback and authenticated desktop/mobile rendering were checked.
- Opt-in notification delivery `377c44f7-416a-4deb-bca7-64103db4162e` was accepted
  by SMTP at 02:46:32 UTC. The owner explicitly confirmed actual receipt; folder
  was not specified. The labeled test follow-up was completed afterward.

The remaining requirement is actual automatic worker execution. Main manual
runs `47253547847` and `47254136926` succeeded, but no native `schedule` runs
were observed through 04:10 UTC. Workflow active/default-main/Actions permissions
were checked; changing cron and disable/enable did not produce an event.
`production-runtime.yml` replaces the old workflow registration and shifts the
offset by one minute while keeping twelve invocations per hour, the same main-only
environment and shared concurrency group. This is an unproven registration recovery
attempt, not evidence of automatic execution. Observe the new native schedule run,
its successful full handler startup/shutdown and matching stored worker presence
before declaring all five requirements complete.
